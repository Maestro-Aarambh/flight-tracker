import assert from "node:assert/strict";

import {
    AdsblolProvider,
} from "../lib/telemetry/providers/adsblol-provider";

import { FlightSchema } from "../lib/flight";

async function main(): Promise<void> {

    const provider = new AdsblolProvider({
        apiKey: process.env.ADSBLOL_API_KEY || undefined,
        requestTimeoutMs: 30_000,
    });

    const start = performance.now();

    const snapshot = await provider.fetchSnapshot({
        bounds: {
            minLatitude: 26,
            maxLatitude: 30,
            minLongitude: 75,
            maxLongitude: 79,
        },
    });

    const duration = performance.now() - start;

    const now = Date.now() / 1000;

    const eligible = snapshot.flights.filter(
        flight =>
            !flight.onGround &&
            flight.timePosition !== null &&
            flight.velocityMps !== null &&
            flight.velocityMps > 0 &&
            flight.trueTrackDegrees !== null
    );

    const ages = eligible.map(
        flight => now - flight.timePosition!
    );

    const fresh = ages.filter(
        age => age >= 0 && age < 60
    ).length;

    const estimated = ages.filter(
        age => age >= 60 && age < 180
    ).length;

    const stale = ages.filter(
        age => age >= 180
    ).length;

    const future = ages.filter(
        age => age < 0
    ).length;

    for (const flight of snapshot.flights) {
        assert.ok(FlightSchema.safeParse(flight).success);
        assert.equal(flight.provider, "adsblol");
        assert.equal(flight.snapshotTime, snapshot.snapshotTime);
    }

    console.table({
        provider: snapshot.provider,
        requestDurationMs: duration.toFixed(2),
        snapshotAgeSeconds: (now - snapshot.snapshotTime).toFixed(2),
        totalAircraft: snapshot.flights.length,
        predictionEligible: eligible.length,
        freshAircraft: fresh,
        estimatedAircraft: estimated,
        staleAircraft: stale,
        futureObservations: future,
        averageObservationAgeSeconds: ages.length
            ? (ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(2)
            : "N/A",
    });

    console.log("\nFirst normalized aircraft:");

    console.log(snapshot.flights[0] ?? "No aircraft returned");

    if (snapshot.flights.length === 0) {
        console.warn("Inconclusive: no aircraft available for validation.");
        return;
    }

    console.log("\nADSB.lol live compatibility checks passed.");
}

void main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});