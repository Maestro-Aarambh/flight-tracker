import { redis } from "../server/config/redis";
import { fetchOpenSkyStates } from "../server/services/opensky-client";
import { parseOpenSkyResponse } from "../lib/opensky-parser";
import {
  storeFlightSnapshot,
  getFlightsInArea,
} from "../server/services/flight-cache";

async function main() {
  try {
    console.log("Fetching live aircraft...");

    const rawResponse = await fetchOpenSkyStates();

    const snapshot = parseOpenSkyResponse(rawResponse);

    await storeFlightSnapshot(snapshot);

    console.log(
      "Total aircraft:",
      snapshot.flights.length
    );

    const result = await getFlightsInArea({
      longitude: 81,
      latitude: 28.5,
      widthKm: 300,
      heightKm: 300,
    });

    if (result === null) {
      throw new Error("No usable snapshot available");
    }

    console.log(
      "Matching aircraft:",
      result.flights.length
    );

    console.table(
      result.flights.map((flight) => ({
        icao24: flight.icao24,
        callsign: flight.callsign,
        longitude: flight.longitude,
        latitude: flight.latitude,
        altitude: flight.baroAltitudeMeters,
      }))
    );
  } finally {
    redis.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Spatial query test failed:", error);
  process.exitCode = 1;
});