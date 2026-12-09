import assert from "node:assert/strict";

import type { Flight } from "../lib/flight";

import type {
    PredictedPosition,
} from "../lib/dead-reckoning";

import {
    predictAircraftPosition,
} from "../lib/dead-reckoning";

import {
    createReconciledAircraft,
    reconcileAircraft,
    getReconciledPosition,
    writeReconciledPosition,
} from "../lib/flight-reconciliation";

import {
    RENDER_CONFIG,
} from "../lib/render-config";


// CONFIGURATION

const EPSILON = 0.000001;

const TIME = 1000;

const DURATION =
    RENDER_CONFIG.reconciliation.correctionDurationSeconds;


// TEST TELEMETRY

function createFlight(
    overrides: Partial<Flight> = {}
): Flight {

    return {
        icao24: "abc123",
        callsign: "TEST123",
        originCountry: "India",

        latitude: 28.5,
        longitude: 81,

        baroAltitudeMeters: 10000,
        geoAltitudeMeters: 11000,

        velocityMps: 250,
        trueTrackDegrees: 90,
        verticalRateMps: 0,

        onGround: false,

        timePosition: TIME,
        lastContact: TIME,

        sensors: null,
        squawk: null,
        spi: false,
        positionSource: 0,

        snapshotTime: TIME,

        ...overrides,
    };
}


// REUSABLE POSITION

const target: PredictedPosition = {
    latitude: 0,
    longitude: 0,
    altitude: 0,
};


// ASSERTION HELPER

function assertPosition(
    actual: PredictedPosition,
    expected: PredictedPosition
): void {

    assert.ok(
        Math.abs(
            actual.latitude - expected.latitude
        ) < EPSILON
    );

    assert.ok(
        Math.abs(
            actual.longitude - expected.longitude
        ) < EPSILON
    );

    assert.ok(
        Math.abs(
            actual.altitude - expected.altitude
        ) < EPSILON
    );
}


// INITIAL AIRCRAFT

const flight = createFlight();

const aircraft = createReconciledAircraft(
    flight,
    TIME
);


// TEST 1 — INITIAL POSITION

writeReconciledPosition(
    aircraft,
    TIME,
    target
);

assertPosition(target, {
    latitude: flight.latitude,
    longitude: flight.longitude,
    altitude: 11000,
});

console.log("PASS: Initial position");


// TEST 2 — TARGET REUSE

const result = writeReconciledPosition(
    aircraft,
    TIME + 1,
    target
);

assert.strictEqual(result, target);

console.log("PASS: Target object reused");


// TEST 3 — NO CORRECTION

writeReconciledPosition(
    aircraft,
    TIME + 10,
    target
);

assertPosition(
    target,
    predictAircraftPosition(
        flight,
        TIME + 10
    )
);

console.log("PASS: Uncorrected prediction");


// NEW OBSERVATION

const updateTime = TIME + 10;

const incoming = createFlight({
    latitude: 28.52,
    longitude: 81.03,

    geoAltitudeMeters: 11200,

    timePosition: updateTime,
    lastContact: updateTime,
    snapshotTime: updateTime,
});

const previousPosition =
    getReconciledPosition(
        aircraft,
        updateTime
    );

const reconciled = reconcileAircraft(
    aircraft,
    incoming,
    updateTime
);


// TEST 4 — CORRECTION CONTINUITY

writeReconciledPosition(
    reconciled,
    updateTime,
    target
);

assertPosition(
    target,
    previousPosition
);

console.log("PASS: Correction continuity");


// TEST 5 — HALFWAY CORRECTION

const halfwayTime =
    updateTime + DURATION / 2;

const halfwayPrediction =
    predictAircraftPosition(
        incoming,
        halfwayTime
    );

writeReconciledPosition(
    reconciled,
    halfwayTime,
    target
);

assertPosition(target, {
    latitude:
        halfwayPrediction.latitude +
        reconciled.correctionOffset.latitude * 0.5,

    longitude:
        halfwayPrediction.longitude +
        reconciled.correctionOffset.longitude * 0.5,

    altitude:
        halfwayPrediction.altitude +
        reconciled.correctionOffset.altitude * 0.5,
});

console.log("PASS: Halfway correction");


// TEST 6 — COMPLETED CORRECTION

const completedTime =
    updateTime + DURATION + 1;

writeReconciledPosition(
    reconciled,
    completedTime,
    target
);

assertPosition(
    target,
    predictAircraftPosition(
        incoming,
        completedTime
    )
);

console.log("PASS: Completed correction");


// TEST 7 — ANTIMERIDIAN CORRECTION

const datelineAircraft =
    createReconciledAircraft(
        createFlight({
            longitude: 179.99,
            onGround: true,
        }),
        TIME
    );

const datelineIncoming = createFlight({
    longitude: -179.99,
    onGround: true,

    timePosition: TIME + 10,
    lastContact: TIME + 10,
    snapshotTime: TIME + 10,
});

const datelineReconciled =
    reconcileAircraft(
        datelineAircraft,
        datelineIncoming,
        TIME + 10
    );

assert.ok(
    Math.abs(
        datelineReconciled.correctionOffset.longitude
    ) < 0.1
);

writeReconciledPosition(
    datelineReconciled,
    TIME + 10 + DURATION / 2,
    target
);

assert.ok(
    Math.abs(target.longitude) > 179.9
);

assert.ok(
    target.longitude >= -180 &&
    target.longitude < 180
);

console.log("PASS: Antimeridian correction");


// TEST 8 — BACKWARD COMPATIBILITY

const compatiblePosition =
    getReconciledPosition(
        reconciled,
        halfwayTime
    );

writeReconciledPosition(
    reconciled,
    halfwayTime,
    target
);

assertPosition(
    target,
    compatiblePosition
);

console.log("PASS: Backward-compatible interface");


// TEST 9 — REPEATED OBJECT REUSE

for (let i = 0; i < 10000; i++) {

    const result =
        writeReconciledPosition(
            reconciled,
            updateTime + i / 1000,
            target
        );

    assert.strictEqual(result, target);

    assert.ok(Number.isFinite(target.latitude));

    assert.ok(Number.isFinite(target.longitude));

    assert.ok(Number.isFinite(target.altitude));

}

console.log("PASS: 10,000 repeated reconciliations");


// FINAL REPORT

console.log(
    "\nAll 9 reconciliation allocation tests passed."
);