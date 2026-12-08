import { readFile } from "node:fs/promises";

import { parseOpenSkyResponse } from "../lib/opensky-parser";
import { predictAircraftPosition } from "../lib/dead-reckoning";

async function main() {
    const file = await readFile(
        "data/opensky-response.json",
        "utf8"
    );

    const rawResponse = JSON.parse(
        file.replace(/^\uFEFF/, "")
    );

    const snapshot = parseOpenSkyResponse(rawResponse);

    const flight = snapshot.flights.find(
        (flight) =>
            !flight.onGround &&
            flight.velocityMps !== null &&
            flight.trueTrackDegrees !== null &&
            flight.timePosition !== null
    );

    if (!flight || flight.timePosition === null) {
        throw new Error("No suitable aircraft found");
    }

    console.log("Aircraft:", flight.callsign);
    console.log("ICAO24:", flight.icao24);
    console.log("Velocity:", flight.velocityMps, "m/s");
    console.log("True track:", flight.trueTrackDegrees);
    console.log("Vertical rate:", flight.verticalRateMps);

    const intervals = [0, 10, 20, 30, 60, 120];

    const results = intervals.map((seconds) => {
        const predicted = predictAircraftPosition(
            flight,
            flight.timePosition! + seconds
        );

        return {
            elapsed: seconds,
            latitude: predicted.latitude.toFixed(6),
            longitude: predicted.longitude.toFixed(6),
            altitude: predicted.altitude.toFixed(2),
        };
    });

    console.table(results);
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});