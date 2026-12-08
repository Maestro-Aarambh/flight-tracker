import { fetchOpenSkyStates } from "../server/services/opensky-client";
import { parseOpenSkyResponse } from "../lib/opensky-parser";

const POLL_INTERVAL_MS = 30_000;

async function ingestFlights(): Promise<void> {
    try {
        console.log("\nFetching aircraft data...");

        const rawResponse = await fetchOpenSkyStates();

        const snapshot = parseOpenSkyResponse(rawResponse);

        console.log("Snapshot time:", snapshot.snapshotTime);
        console.log("Aircraft count:", snapshot.flights.length);

        // Redis storage will be integrated here.

    } catch (error) {
        console.error("Ingestion failed:", error);
    } finally {
        setTimeout(ingestFlights, POLL_INTERVAL_MS);
    }
}

console.log("Flight ingestion worker started.");

void ingestFlights();