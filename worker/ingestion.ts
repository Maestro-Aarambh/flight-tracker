import {
    fetchOpenSkyStates,
    OpenSkyApiError,
} from "../server/services/opensky-client";

import {
    parseOpenSkyResponse,
} from "../lib/opensky-parser";

import {
    storeFlightSnapshot,
} from "../server/services/flight-cache";

import { redis } from "../server/config/redis";


// CONFIGURATION

const POLL_INTERVAL_MS = Number(
    process.env.OPENSKY_POLL_INTERVAL_MS ?? 60_000
);

const MAX_BACKOFF_MS = 30 * 60 * 1000;

const MIN_RATE_LIMIT_BACKOFF_MS = 5 * 60 * 1000;

const MAX_TIMER_MS = 2_147_483_647;


// VALIDATE CONFIGURATION

if (
    !Number.isFinite(POLL_INTERVAL_MS) ||
    POLL_INTERVAL_MS < 10_000 ||
    POLL_INTERVAL_MS > MAX_TIMER_MS
) {
    throw new Error(
        "Invalid OPENSKY_POLL_INTERVAL_MS"
    );
}


// WORKER STATE

let isRunning = true;

let consecutiveFailures = 0;

let timer: ReturnType<typeof setTimeout> | null = null;

let activeIngestion: Promise<void> | null = null;


// BACKOFF CALCULATION

function calculateBackoff(): number {

    const exponentialDelay =
        POLL_INTERVAL_MS *
        Math.pow(
            2,
            Math.min(consecutiveFailures, 20)
        );

    // Add jitter to prevent synchronized retries

    const jitter = Math.random() * 5000;

    return Math.min(
        exponentialDelay + jitter,
        MAX_BACKOFF_MS
    );

}


// DETERMINE RETRY DELAY

function getRetryDelay(error: unknown): number {

    const backoff = calculateBackoff();

    if (
        error instanceof OpenSkyApiError &&
        error.status === 429
    ) {

        const serverDelay =
            error.retryAfterSeconds === null
                ? 0
                : error.retryAfterSeconds * 1000;

        return Math.max(
            serverDelay + 1000,
            MIN_RATE_LIMIT_BACKOFF_MS,
            backoff
        );

    }

    return backoff;

}


// INGEST AIRCRAFT

async function ingestFlights(): Promise<number> {

    try {

        console.log("\nFetching aircraft data...");

        const response =
            await fetchOpenSkyStates();


        // NORMALIZE TELEMETRY

        const snapshot =
            parseOpenSkyResponse(response);


        // STORE SNAPSHOT

        await storeFlightSnapshot(snapshot);


        // RESET FAILURE COUNTER

        consecutiveFailures = 0;


        console.log(
            `Snapshot: ${snapshot.snapshotTime}`
        );

        console.log(
            `Aircraft stored: ${snapshot.flights.length}`
        );

        return POLL_INTERVAL_MS;

    } catch (error) {

        consecutiveFailures++;

        console.error(
            "Ingestion failed:",
            error
        );


        const retryDelay = getRetryDelay(error);


        if (
            error instanceof OpenSkyApiError &&
            error.status === 429
        ) {

            console.warn(
                "OpenSky rate limit reached."
            );

            console.warn(
                `Server retry interval: ${error.retryAfterSeconds ?? "Not provided"
                } seconds`
            );

        }


        console.warn(
            `Consecutive failures: ${consecutiveFailures}`
        );

        return retryDelay;

    }

}


// SCHEDULE NEXT INGESTION

function scheduleNextIngestion(delay: number): void {

    if (!isRunning) return;

    const nextAttemptAt = Date.now() + delay;

    console.log(
        `Next ingestion in ${Math.ceil(delay / 1000)} seconds.`
    );

    console.log(
        `Next attempt: ${new Date(nextAttemptAt).toISOString()}`
    );


    // Respect delays larger than Node's timer limit

    function scheduleRemainingDelay() {

        if (!isRunning) return;

        const remaining =
            nextAttemptAt - Date.now();

        if (remaining <= 0) {

            runIngestion();

            return;

        }

        timer = setTimeout(
            scheduleRemainingDelay,
            Math.min(remaining, MAX_TIMER_MS)
        );

    }

    scheduleRemainingDelay();

}


// RUN INGESTION CYCLE

function runIngestion(): void {

    if (!isRunning || activeIngestion) return;

    activeIngestion = (async () => {

        const nextDelay =
            await ingestFlights();

        if (isRunning) {

            scheduleNextIngestion(nextDelay);

        }

    })().finally(() => {

        activeIngestion = null;

    });

}


// GRACEFUL SHUTDOWN

async function shutdown(
    signal: string
): Promise<void> {

    if (!isRunning) return;

    console.log(
        `\nReceived ${signal}. Shutting down worker...`
    );

    isRunning = false;


    // CANCEL SCHEDULED INGESTION

    if (timer !== null) {

        clearTimeout(timer);

        timer = null;

    }


    // ALLOW ACTIVE INGESTION TO FINISH

    if (activeIngestion) {

        await activeIngestion;

    }


    // CLOSE REDIS CONNECTION

    redis.disconnect();

    console.log(
        "Flight ingestion worker stopped."
    );

}


// PROCESS SIGNALS

process.on("SIGINT", () => {

    void shutdown("SIGINT");

});

process.on("SIGTERM", () => {

    void shutdown("SIGTERM");

});


// START WORKER

console.log(
    "Flight ingestion worker started."
);

console.log(
    `Polling interval: ${POLL_INTERVAL_MS} ms`
);

console.log(
    "OAuth2 authentication enabled."
);

runIngestion();