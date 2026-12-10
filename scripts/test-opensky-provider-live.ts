import assert from "node:assert/strict";

import {
    loadTelemetryConfig,
} from "../lib/telemetry/config";

import {
    OpenSkyProvider,
} from "../lib/telemetry/providers/opensky-provider";

import {
    FlightSchema,
} from "../lib/flight";

import {
    isTelemetryProviderError,
} from "../lib/telemetry/errors";


// TELEMETRY FRESHNESS THRESHOLDS

const FRESH_THRESHOLD_SECONDS = 60;

const STALE_THRESHOLD_SECONDS = 180;


// LIVE PROVIDER VALIDATION

async function main(): Promise<void> {

    console.log(
        "\nStarting OpenSky live provider validation..."
    );


    // LOAD CONFIGURATION

    const config =
        loadTelemetryConfig(process.env);


    // CREATE PROVIDER

    const provider = new OpenSkyProvider(
        config.providers.opensky
    );


    // VALIDATE PROVIDER AVAILABILITY

    if (!config.providers.opensky.enabled) {
        throw new Error(
            "OpenSky provider is disabled"
        );
    }


    // FETCH LIVE TELEMETRY

    const startTime = performance.now();

    const snapshot =
        await provider.fetchSnapshot();

    const requestDurationMs =
        performance.now() - startTime;


    // VALIDATE SNAPSHOT METADATA

    assert.equal(
        snapshot.provider,
        "opensky"
    );

    assert.ok(
        Number.isFinite(snapshot.snapshotTime)
    );

    assert.ok(
        Number.isFinite(snapshot.receivedAt)
    );

    console.log(
        "PASS: Live provider snapshot structure"
    );


    // AIRCRAFT STATISTICS

    let validAircraft = 0;
    let invalidAircraft = 0;

    let airborneAircraft = 0;
    let groundedAircraft = 0;

    let predictionEligible = 0;

    let freshAircraft = 0;
    let estimatedAircraft = 0;
    let staleAircraft = 0;

    let futureObservations = 0;

    let snapshotTimestampMismatches = 0;

    let duplicateAircraft = 0;


    // OBSERVATION AGE STATISTICS

    let totalObservationAge = 0;

    let minimumObservationAge = Infinity;

    let maximumObservationAge = 0;


    // UNIQUE AIRCRAFT IDENTITIES

    const aircraftIdentities =
        new Set<string>();


    // USE ONE COMMON REFERENCE TIME

    const now = Date.now() / 1000;


    // VALIDATE AIRCRAFT

    for (const flight of snapshot.flights) {

        const result =
            FlightSchema.safeParse(flight);

        if (!result.success) {

            invalidAircraft++;

            continue;
        }

        validAircraft++;


        // CHECK DUPLICATE IDENTITIES

        if (aircraftIdentities.has(flight.icao24)) {

            duplicateAircraft++;

        } else {

            aircraftIdentities.add(
                flight.icao24
            );
        }


        // VALIDATE SNAPSHOT ASSOCIATION

        if (
            flight.snapshotTime !==
            snapshot.snapshotTime
        ) {
            snapshotTimestampMismatches++;
        }


        // CLASSIFY AIRCRAFT STATUS

        if (flight.onGround) {

            groundedAircraft++;

            continue;
        }

        airborneAircraft++;


        // VALIDATE MOVEMENT TELEMETRY

        if (
            flight.timePosition === null ||

            flight.velocityMps === null ||

            flight.velocityMps <= 0 ||

            flight.trueTrackDegrees === null
        ) {
            continue;
        }


        predictionEligible++;


        // CALCULATE ACTUAL OBSERVATION AGE

        const age =
            now - flight.timePosition;


        // DETECT FUTURE OBSERVATIONS

        if (age < 0) {

            futureObservations++;

            continue;
        }


        totalObservationAge += age;

        minimumObservationAge = Math.min(
            minimumObservationAge,
            age
        );

        maximumObservationAge = Math.max(
            maximumObservationAge,
            age
        );


        // CLASSIFY TELEMETRY FRESHNESS

        if (age < FRESH_THRESHOLD_SECONDS) {

            freshAircraft++;

        } else if (age < STALE_THRESHOLD_SECONDS) {

            estimatedAircraft++;

        } else {

            staleAircraft++;
        }
    }


    // VALIDATE AIRCRAFT ACCOUNTING

    assert.equal(
        validAircraft + invalidAircraft,
        snapshot.flights.length
    );

    assert.equal(
        airborneAircraft + groundedAircraft,
        validAircraft
    );

    assert.equal(
        freshAircraft +
        estimatedAircraft +
        staleAircraft +
        futureObservations,

        predictionEligible
    );

    assert.equal(invalidAircraft, 0);

    assert.equal(snapshotTimestampMismatches, 0);

    console.log(
        "PASS: Normalized aircraft schema validation"
    );

    console.log(
        "PASS: Aircraft population accounting"
    );

    console.log(
        "PASS: Observation timestamp preservation"
    );


    // COMPUTE SUMMARY STATISTICS

    const observationSamples =
        predictionEligible -
        futureObservations;


    const averageObservationAge =
        observationSamples > 0

            ? totalObservationAge /
                observationSamples

            : null;


    const expectedMovingAircraft =
        freshAircraft + estimatedAircraft;


    // LIVE PROVIDER REPORT

    console.table({

        provider:
            snapshot.provider,

        snapshotTime:
            new Date(
                snapshot.snapshotTime * 1000
            ).toISOString(),

        receivedAt:
            new Date(
                snapshot.receivedAt * 1000
            ).toISOString(),

        requestDurationMs:
            requestDurationMs.toFixed(2),

        snapshotAgeSeconds:
            (now - snapshot.snapshotTime)
                .toFixed(2),

        totalAircraft:
            snapshot.flights.length,

        validAircraft,

        invalidAircraft,

        uniqueAircraft:
            aircraftIdentities.size,

        duplicateAircraft,

        airborneAircraft,

        groundedAircraft,

        predictionEligible,

        freshAircraft,

        estimatedAircraft,

        staleAircraft,

        expectedMovingAircraft,

        futureObservations,

        snapshotTimestampMismatches,

        minimumObservationAgeSeconds:

            observationSamples > 0

                ? minimumObservationAge.toFixed(2)

                : "N/A",

        maximumObservationAgeSeconds:

            observationSamples > 0

                ? maximumObservationAge.toFixed(2)

                : "N/A",

        averageObservationAgeSeconds:

            averageObservationAge !== null

                ? averageObservationAge.toFixed(2)

                : "N/A",

    });


    // DATA QUALITY WARNINGS

    if (snapshot.flights.length === 0) {

        console.warn(
            "WARNING: Provider returned no valid aircraft."
        );
    }

    if (duplicateAircraft > 0) {

        console.warn(
            "WARNING: Duplicate aircraft identities detected."
        );
    }

    if (futureObservations > 0) {

        console.warn(
            "WARNING: Future observation timestamps detected."
        );
    }

    if (expectedMovingAircraft === 0) {

        console.warn(
            "WARNING: No aircraft within prediction horizon."
        );
    }


    console.log(
        "\nOpenSky live provider compatibility checks passed."
    );

}


// ERROR HANDLING

void main().catch(error => {

    if (isTelemetryProviderError(error)) {

        console.error({

            provider: error.provider,

            code: error.code,

            message: error.message,

            statusCode: error.statusCode,

            retryable: error.retryable,

            retryAfterMs: error.retryAfterMs,

        });

    } else {

        console.error(
            error instanceof Error
                ? error.message
                : "Unexpected validation failure"
        );
    }

    process.exitCode = 1;

});