import { redis } from "../server/config/redis";
import { fetchOpenSkyStates } from "../server/services/opensky-client";
import { parseOpenSkyResponse } from "../lib/opensky-parser";
import { storeFlightSnapshot } from "../server/services/flight-cache";

async function main() {
  try {
    console.log("Fetching live aircraft...");

    const rawResponse = await fetchOpenSkyStates();

    const snapshot = parseOpenSkyResponse(rawResponse);

    console.log(
      "Aircraft received:",
      snapshot.flights.length
    );

    await storeFlightSnapshot(snapshot);

    const latest = await redis.get("flights:latest");

    console.log("Latest snapshot:", latest);

    const dataKey = `flights:${latest}:data`;
    const geoKey = `flights:${latest}:geo`;

    console.log(
      "Stored aircraft:",
      await redis.hlen(dataKey)
    );

    console.log(
      "Spatially indexed aircraft:",
      await redis.zcard(geoKey)
    );

    console.log(
      "Remaining TTL:",
      await redis.ttl(dataKey),
      "seconds"
    );
  } finally {
    redis.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Flight cache test failed:", error);
  process.exitCode = 1;
});