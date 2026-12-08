
import { readFile } from "node:fs/promises";
import { parseOpenSkyResponse } from "../lib/opensky-parser";

async function main() {
  // Read the actual OpenSky response saved earlier
  const file = await readFile(
    "data/opensky-response.json",
    "utf-8"
  );

  // Convert JSON text into a JavaScript object
  const rawResponse = JSON.parse(
  file.replace(/^\uFEFF/, "")
);

  // Normalize and validate the aircraft data
  const snapshot = parseOpenSkyResponse(rawResponse);

  console.log("Snapshot time:", snapshot.snapshotTime);
  console.log("Successfully parsed flights:", snapshot.flights.length);

  console.log("\nFirst normalized aircraft:");
  console.log(JSON.stringify(snapshot.flights[0], null, 2));
}

main().catch(console.error);
