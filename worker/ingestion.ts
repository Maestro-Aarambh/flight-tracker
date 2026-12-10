import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import { redis } from "../server/config/redis";

import {
    storeFlightSnapshot,
} from "../server/services/flight-cache";

import {
    fetchOpenSkyStates,
} from "../server/services/opensky-client";

import {
    loadTelemetryConfig,
} from "../lib/telemetry/config";

import {
    OpenSkyProvider,
} from "../lib/telemetry/providers/opensky-provider";

import {
    AdsblolProvider,
} from "../lib/telemetry/providers/adsblol-provider";

import {
    TelemetryProviderError,
    normalizeTelemetryError,
} from "../lib/telemetry/errors";

import type {
    TelemetryProviderId,
    TelemetrySnapshot,
} from "../lib/telemetry/types";

import type {
    Flight,
} from "../lib/flight";


// CONFIGURATION

const config = loadTelemetryConfig(process.env);

const MAX_BACKOFF_MS = 30 * 60 * 1000;

const MIN_RATE_LIMIT_BACKOFF_MS = 5 * 60 * 1000;

const BUDGET_WINDOW_MS = 24 * 60 * 60 * 1000;

const MAX_GLOBAL_SNAPSHOT_AGE_SECONDS = 180;

const MAX_REGIONAL_OBSERVATION_AGE_SECONDS = 180;


// SUPPORTED OPERATING MODES

if (
    config.primaryProvider !== "opensky" ||
    !config.providers.opensky.enabled
) {
    throw new Error(
        "Worldwide ingestion currently requires OpenSky"
    );
}

if (config.mode === "failover") {
    throw new Error(
        "Worldwide failover is not supported by regional ADSB.lol access"
    );
}

const HYBRID_ENABLED =
    config.mode === "hybrid" &&
    config.providers.adsblol.enabled;


// INITIAL REGIONAL COVERAGE
//
// Delhi and surrounding regions.
// Dynamic viewport coverage will be added later.

const REGIONAL_BOUNDS = {
    minLatitude: 26,
    maxLatitude: 30,
    minLongitude: 75,
    maxLongitude: 79,
};


// WORKER STATE

const shutdownController = new AbortController();

let globalSnapshot: TelemetrySnapshot | null = null;

let regionalSnapshot: TelemetrySnapshot | null = null;

let lastPublishedTime = 0;


// PERSISTENT REQUEST BUDGET
//
// Redis sorted sets maintain a rolling 24-hour window.
// Each member represents one consumed request or credit.
//
// Lua ensures checking and reserving the budget
// happens atomically.

const RESERVE_BUDGET_SCRIPT = `
    local key = KEYS[1]

    local budget = tonumber(ARGV[1])
    local cost = tonumber(ARGV[2])
    local window = tonumber(ARGV[3])
    local requestId = ARGV[4]

    local redisTime = redis.call("TIME")

    local now =
        tonumber(redisTime[1]) * 1000 +
        math.floor(tonumber(redisTime[2]) / 1000)

    redis.call(
        "ZREMRANGEBYSCORE",
        key,
        "-inf",
        now - window
    )

    local used = redis.call("ZCARD", key)

    if used + cost > budget then

        local required = used + cost - budget

        local entry = redis.call(
            "ZRANGE",
            key,
            required - 1,
            required - 1,
            "WITHSCORES"
        )

        if #entry < 2 then
            return window
        end

        return math.max(
            1000,
            tonumber(entry[2]) + window - now
        )
    end

    for i = 1, cost do

        redis.call(
            "ZADD",
            key,
            now,
            requestId .. ":" .. i
        )

    end

    redis.call("PEXPIRE", key, window + 60000)

    return 0
`;


// RESERVE REQUEST BUDGET

async function reserveBudget(
    provider: TelemetryProviderId,
    cost: number
): Promise<void> {

    const budget =
        config.providers[provider].dailyRequestBudget;

    if (
        !Number.isSafeInteger(cost) ||
        cost <= 0 ||
        cost > budget
    ) {
        throw new TelemetryProviderError({
            provider,
            code: "INVALID_REQUEST",
            message: "Invalid request budget cost",
        });
    }

    const result = await redis.eval(
        RESERVE_BUDGET_SCRIPT,
        1,
        `telemetry:budget:${provider}`,
        String(budget),
        String(cost),
        String(BUDGET_WINDOW_MS),
        randomUUID()
    );

    const retryAfterMs = Number(result);

    if (
        !Number.isFinite(retryAfterMs) ||
        retryAfterMs < 0
    ) {
        throw new Error(
            "Invalid Redis budget reservation result"
        );
    }

    if (retryAfterMs > 0) {
        throw new TelemetryProviderError({
            provider,
            code: "BUDGET_EXHAUSTED",
            message: `${provider} local request budget exhausted`,
            retryAfterMs,
        });
    }
}


// PROVIDER INSTANCES

const opensky = new OpenSkyProvider(
    config.providers.opensky,

    // Reserve credits before every actual HTTP attempt,
    // including the client's automatic 401 retry.

    (bounds, options) =>
        fetchOpenSkyStates(bounds, {
            ...options,

            beforeRequest: () =>
                reserveBudget(
                    "opensky",
                    config.providers.opensky.globalRequestCost
                ),
        })
);


const adsblol = new AdsblolProvider(
    config.providers.adsblol
);


// PROVIDER SCHEDULING STATE

interface ProviderSchedule {
    nextRunAt: number;
    consecutiveFailures: number;
}


const schedules: Record<
    TelemetryProviderId,
    ProviderSchedule
> = {

    opensky: {
        nextRunAt: 0,
        consecutiveFailures: 0,
    },

    adsblol: {
        nextRunAt: 0,
        consecutiveFailures: 0,
    },

};


// OBSERVATION COMPARISON
//
// Last contact is not necessarily a position update.
// Compare actual position timestamps only.

function positionTimestamp(flight: Flight): number {

    return flight.timePosition ?? -Infinity;

}


// COMBINE GLOBAL AND REGIONAL TELEMETRY

function mergeAircraft(
    global: TelemetrySnapshot,
    regional: TelemetrySnapshot | null,
    nowSeconds: number
): Flight[] {

    const merged = new Map<string, Flight>();


    // BASE WORLDWIDE POPULATION

    for (const flight of global.flights) {

        const existing = merged.get(flight.icao24);

        if (
            !existing ||
            positionTimestamp(flight) >
            positionTimestamp(existing)
        ) {
            merged.set(flight.icao24, flight);
        }
    }


    // NO REGIONAL DATA YET

    if (!regional) {
        return Array.from(merged.values());
    }


    // SUPPLEMENT WITH FRESH REGIONAL OBSERVATIONS

    for (const flight of regional.flights) {

        if (flight.timePosition === null) {
            continue;
        }

        const age =
            nowSeconds - flight.timePosition;

        if (
            age < 0 ||
            age >= MAX_REGIONAL_OBSERVATION_AGE_SECONDS
        ) {
            continue;
        }

        const existing = merged.get(flight.icao24);


        // ADD PREVIOUSLY UNKNOWN AIRCRAFT

        if (!existing) {

            merged.set(flight.icao24, flight);

            continue;
        }


        // REPLACE ONLY WITH A NEWER POSITION

        if (
            positionTimestamp(flight) >
            positionTimestamp(existing)
        ) {

            merged.set(flight.icao24, flight);

        }

    }

    return Array.from(merged.values());
}


// PUBLISH COMPLETE SNAPSHOT

async function publishSnapshot(): Promise<void> {

    // Never replace global coverage with regional data.

    if (!globalSnapshot) {
        return;
    }

    const nowSeconds = Date.now() / 1000;

    const globalAge =
        nowSeconds - globalSnapshot.snapshotTime;


    // Do not repeatedly republish an expired global base.

    if (
        globalAge < 0 ||
        globalAge >= MAX_GLOBAL_SNAPSHOT_AGE_SECONDS
    ) {

        console.warn(
            "Global snapshot is stale. Skipping publication."
        );

        return;
    }


    // COMBINE PROVIDER DATA

    const flights = mergeAircraft(
        globalSnapshot,
        regionalSnapshot,
        nowSeconds
    );


    // COUNT CONTRIBUTIONS

    let openskyCount = 0;

    let adsblolCount = 0;

    for (const flight of flights) {

        if (flight.provider === "adsblol") {

            adsblolCount++;

        } else {

            openskyCount++;

        }
    }


    // UNIQUE PUBLICATION TIMESTAMP
    //
    // This identifies the combined cache generation.
    // Individual aircraft retain their source timestamps.

    const publicationTime = Math.max(
        nowSeconds,
        lastPublishedTime + 0.001
    );


    // STORE COMPLETE WORLDWIDE POPULATION

    await storeFlightSnapshot({
        snapshotTime: publicationTime,
        flights,
    });

    lastPublishedTime = publicationTime;


    // REPORT PROVIDER CONTRIBUTIONS

    console.table({

        totalAircraft: flights.length,

        openskyAircraft: openskyCount,

        adsblolAircraft: adsblolCount,

        globalSnapshotAgeSeconds:
            globalAge.toFixed(2),

        regionalSnapshotAgeSeconds:
            regionalSnapshot
                ? (
                    nowSeconds -
                    regionalSnapshot.snapshotTime
                ).toFixed(2)
                : "N/A",

    });
}


// RETRY DELAY

function calculateRetryDelay(
    provider: TelemetryProviderId,
    error: TelemetryProviderError
): number {

    const schedule = schedules[provider];

    const pollInterval =
        config.providers[provider].pollIntervalMs;

    const exponentialDelay =
        pollInterval *
        Math.pow(
            2,
            Math.min(schedule.consecutiveFailures, 20)
        );

    const backoff = Math.min(
        exponentialDelay + Math.random() * 5000,
        MAX_BACKOFF_MS
    );

    const serverDelay =
        error.retryAfterMs ?? 0;


    if (error.code === "BUDGET_EXHAUSTED") {

        return Math.max(
            serverDelay + 1000,
            pollInterval
        );
    }


    if (error.code === "RATE_LIMITED") {

        return Math.max(
            serverDelay + 1000,
            MIN_RATE_LIMIT_BACKOFF_MS,
            backoff
        );
    }


    if (!error.retryable) {

        return Math.max(
            MAX_BACKOFF_MS,
            serverDelay
        );
    }


    return Math.max(
        backoff,
        serverDelay
    );
}


// FETCH ONE PROVIDER

async function ingestProvider(
    provider: TelemetryProviderId
): Promise<void> {

    const schedule = schedules[provider];

    try {

        console.log(
            `\nFetching ${provider} telemetry...`
        );


        if (provider === "opensky") {

            const snapshot =
                await opensky.fetchSnapshot({
                    signal: shutdownController.signal,
                });


            // Protect worldwide coverage against
            // an unexpectedly empty provider response.

            if (snapshot.flights.length === 0) {

                throw new TelemetryProviderError({
                    provider,
                    code: "INVALID_RESPONSE",
                    message:
                        "OpenSky returned an empty worldwide snapshot",
                });
            }


            // Never replace a newer global snapshot
            // with an older provider response.

            if (
                !globalSnapshot ||
                snapshot.snapshotTime >
                globalSnapshot.snapshotTime
            ) {

                globalSnapshot = snapshot;

            }

        } else {

            shutdownController.signal.throwIfAborted();

            await reserveBudget("adsblol", 1);

            const snapshot =
                await adsblol.fetchSnapshot({
                    bounds: REGIONAL_BOUNDS,
                    signal: shutdownController.signal,
                });

            if (
                !regionalSnapshot ||
                snapshot.snapshotTime >
                regionalSnapshot.snapshotTime
            ) {

                regionalSnapshot = snapshot;

            }
        }


        // RESET PROVIDER FAILURE STATE

        schedule.consecutiveFailures = 0;

        schedule.nextRunAt =
            Date.now() +
            config.providers[provider].pollIntervalMs;

    } catch (error) {

        if (shutdownController.signal.aborted) {
            return;
        }

        schedule.consecutiveFailures++;

        const normalized = normalizeTelemetryError(
            provider,
            error
        );

        const retryDelay = calculateRetryDelay(
            provider,
            normalized
        );

        schedule.nextRunAt =
            Date.now() + retryDelay;

        console.error({

            provider,

            code: normalized.code,

            message: normalized.message,

            statusCode: normalized.statusCode,

            nextAttemptSeconds:
                Math.ceil(retryDelay / 1000),

        });

        return;
    }


    // KEEP CACHE ERRORS SEPARATE FROM PROVIDER ERRORS

    if (!shutdownController.signal.aborted) {

        try {

            await publishSnapshot();

        } catch (error) {

            console.error(
                "Combined snapshot publication failed:",
                error instanceof Error
                    ? error.message
                    : "Unknown cache error"
            );
        }
    }
}


// MAIN INGESTION LOOP

async function runWorker(): Promise<void> {

    console.log(
        "Multi-provider ingestion worker started."
    );

    console.table({

        mode: config.mode,

        openskyEnabled: true,

        openskyIntervalMs:
            config.providers.opensky.pollIntervalMs,

        openskyDailyCreditBudget:
            config.providers.opensky.dailyRequestBudget,

        adsblolEnabled: HYBRID_ENABLED,

        adsblolIntervalMs:
            config.providers.adsblol.pollIntervalMs,

        adsblolDailyRequestBudget:
            config.providers.adsblol.dailyRequestBudget,

    });


    const activeProviders: TelemetryProviderId[] =
        HYBRID_ENABLED
            ? ["opensky", "adsblol"]
            : ["opensky"];


    while (!shutdownController.signal.aborted) {

        // Independent schedules, sequential execution.
        // Prevent concurrent cache publication.

        for (const provider of activeProviders) {

            if (shutdownController.signal.aborted) {
                break;
            }

            if (
                Date.now() >=
                schedules[provider].nextRunAt
            ) {

                await ingestProvider(provider);

            }
        }


        if (shutdownController.signal.aborted) {
            break;
        }


        // Sleep until the next provider becomes due.

        const nextRunAt = Math.min(
            ...activeProviders.map(
                provider =>
                    schedules[provider].nextRunAt
            )
        );

        const delay = Math.max(
            100,
            nextRunAt - Date.now()
        );


        try {

            await sleep(
                Math.min(delay, 60_000),
                undefined,
                {
                    signal: shutdownController.signal,
                }
            );

        } catch (error) {

            if (!shutdownController.signal.aborted) {
                throw error;
            }
        }
    }
}


// GRACEFUL SHUTDOWN

function shutdown(signal: string): void {

    if (shutdownController.signal.aborted) {
        return;
    }

    console.log(
        `\nReceived ${signal}. Shutting down worker...`
    );

    shutdownController.abort();
}

process.on("SIGINT", () => shutdown("SIGINT"));

process.on("SIGTERM", () => shutdown("SIGTERM"));


// START WORKER

void runWorker()
    .catch(error => {

        console.error(
            "Fatal ingestion worker error:",
            error instanceof Error
                ? error.message
                : "Unknown error"
        );

        process.exitCode = 1;

    })
    .finally(() => {

        redis.disconnect();

        console.log(
            "Flight ingestion worker stopped."
        );

    });