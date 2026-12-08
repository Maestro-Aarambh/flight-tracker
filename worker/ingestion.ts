import { fetchOpenSkyStates } from "../server/services/opensky-client";
import { parseOpenSkyResponse } from "../lib/opensky-parser";
import { storeFlightSnapshot } from "../server/services/flight-cache";
import { redis } from "../server/config/redis";

const POLL_INTERVAL_MS = Number(
  process.env.OPENSKY_POLL_INTERVAL_MS ?? 30_000
);

if (
  !Number.isFinite(POLL_INTERVAL_MS) ||
  POLL_INTERVAL_MS < 30_000
) {
  throw new Error("Invalid polling interval");
}

let isRunning = true;

let timer: ReturnType<typeof setTimeout> | undefined;

let activeIngestion: Promise<void> | undefined;

async function ingestFlights(): Promise<void> {
  const startTime = Date.now();

  try {
    console.log("\nFetching aircraft data...");

    const rawResponse = await fetchOpenSkyStates();

    const snapshot = parseOpenSkyResponse(rawResponse);

    await storeFlightSnapshot(snapshot);

    const duration = Date.now() - startTime;

    console.log("Snapshot time:", snapshot.snapshotTime);
    console.log("Aircraft count:", snapshot.flights.length);
    console.log("Ingestion duration:", duration, "ms");

  } catch (error) {
    console.error("Ingestion failed:", error);

  } finally {
    if (isRunning) {
      timer = setTimeout(
        runIngestion,
        POLL_INTERVAL_MS
      );
    }
  }
}

function runIngestion(): void {
  if (isRunning) {
    activeIngestion = ingestFlights();
  }
}

async function shutdown(): Promise<void> {
  if (!isRunning) {
    return;
  }

  console.log("\nShutting down ingestion worker...");

  isRunning = false;

  if (timer !== undefined) {
    clearTimeout(timer);
  }

  await activeIngestion;

  redis.disconnect();

  console.log("Redis connection closed.");
  console.log("Worker stopped.");
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

console.log("Flight ingestion worker started.");
console.log("Polling interval:", POLL_INTERVAL_MS, "ms");

runIngestion();