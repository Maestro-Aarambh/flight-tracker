
import { fetchOpenSkyStates } from "../server/services/opensky-client";
import { parseOpenSkyResponse } from "../lib/opensky-parser";

async function main() {
  console.log("Fetching live aircraft data from OpenSky...");

  // Step 1: Fetch the actual API response
  const rawResponse = await fetchOpenSkyStates();

  console.log("API snapshot time:", rawResponse.time);

  // Step 2: Normalize and validate the response
  const snapshot = parseOpenSkyResponse(rawResponse);

  console.log("Successfully parsed:", snapshot.flights.length);

  // Step 3: Inspect the first aircraft
  if (snapshot.flights.length > 0) {
    console.log("\nFirst aircraft:");
    console.log(
      JSON.stringify(snapshot.flights[0], null, 2)
    );
  } else {
    console.log("No aircraft found in this region.");
  }
}

main().catch((error: unknown) => {
  console.error("Live OpenSky test failed:", error);
  process.exitCode = 1;
});
