import assert from "node:assert/strict";

import type { Flight } from "../lib/flight";

import {
    createReconciledAircraft,
    getReconciledPosition,
    reconcileAircraft,
    reconcileFlightSnapshot,
} from "../lib/flight-reconciliation";

import {
    predictAircraftPosition,
} from "../lib/dead-reckoning";

import {
    RENDER_CONFIG,
} from "../lib/render-config";


// TEST CONFIGURATION

const START_TIME = 1000;

const CORRECTION_DURATION =
    RENDER_CONFIG.reconciliation
        .correctionDurationSeconds;

const EPSILON = 0.000001;


// TEST TELEMETRY

const originalFlight: Flight = {

    icao24: "80162f",
    callsign: "TEST001",
    originCountry: "India",

    latitude: 26.5,
    longitude: 81.2,

    baroAltitudeMeters: 10000,
    geoAltitudeMeters: 10000,

    velocityMps: 250,
    trueTrackDegrees: 90,
    verticalRateMps: 0,

    onGround: false,

    timePosition: START_TIME,
    lastContact: START_TIME,

    sensors: null,
    squawk: null,

    spi: false,
    positionSource: 0,

    snapshotTime: START_TIME,
};


// ASSERTION HELPER

function assertApproximatelyEqual(
    actual: number,
    expected: number,
    message: string
) {

    assert.ok(

        Math.abs(actual - expected) < EPSILON,

        `${message}: expected ${expected}, received ${actual}`

    );
}


// TEST 1 — INITIALIZATION

const initialized = createReconciledAircraft(
    originalFlight,
    START_TIME
);

assert.equal(
    initialized.flight.icao24,
    originalFlight.icao24
);

assert.deepEqual(
    initialized.correctionOffset,
    {
        latitude: 0,
        longitude: 0,
        altitude: 0,
    }
);

console.log("PASS: Aircraft initialization");


// TEST 2 — DUPLICATE TELEMETRY

const duplicate = reconcileAircraft(
    initialized,
    { ...originalFlight },
    START_TIME + 1
);

assert.strictEqual(
    duplicate,
    initialized
);

console.log("PASS: Duplicate telemetry ignored");


// TEST 3 — OUTDATED TELEMETRY

const olderFlight: Flight = {

    ...originalFlight,

    timePosition: START_TIME - 10,
    lastContact: START_TIME - 10,
    snapshotTime: START_TIME - 10,
};

const outdated = reconcileAircraft(
    initialized,
    olderFlight,
    START_TIME + 1
);

assert.strictEqual(
    outdated,
    initialized
);

console.log("PASS: Outdated telemetry ignored");


// TEST 4 — POSITION CONTINUITY

const UPDATE_TIME = START_TIME + 30;

const updatedFlight: Flight = {

    ...originalFlight,

    latitude: 26.51,
    longitude: 81.25,

    baroAltitudeMeters: 10100,
    geoAltitudeMeters: 10100,

    timePosition: UPDATE_TIME,
    lastContact: UPDATE_TIME,
    snapshotTime: UPDATE_TIME,
};

const positionBeforeUpdate =
    getReconciledPosition(
        initialized,
        UPDATE_TIME
    );

const reconciled = reconcileAircraft(
    initialized,
    updatedFlight,
    UPDATE_TIME
);

const positionAfterUpdate =
    getReconciledPosition(
        reconciled,
        UPDATE_TIME
    );

assertApproximatelyEqual(
    positionAfterUpdate.latitude,
    positionBeforeUpdate.latitude,
    "Latitude continuity"
);

assertApproximatelyEqual(
    positionAfterUpdate.longitude,
    positionBeforeUpdate.longitude,
    "Longitude continuity"
);

assertApproximatelyEqual(
    positionAfterUpdate.altitude,
    positionBeforeUpdate.altitude,
    "Altitude continuity"
);

console.log("PASS: Position continuity preserved");


// TEST 5 — PARTIAL CORRECTION

const halfwayTime =
    UPDATE_TIME + CORRECTION_DURATION / 2;

const halfwayPosition =
    getReconciledPosition(
        reconciled,
        halfwayTime
    );

const halfwayPrediction =
    predictAircraftPosition(
        updatedFlight,
        halfwayTime
    );

assertApproximatelyEqual(
    halfwayPosition.latitude -
        halfwayPrediction.latitude,

    reconciled.correctionOffset.latitude * 0.5,

    "Halfway latitude correction"
);

assertApproximatelyEqual(
    halfwayPosition.longitude -
        halfwayPrediction.longitude,

    reconciled.correctionOffset.longitude * 0.5,

    "Halfway longitude correction"
);

assertApproximatelyEqual(
    halfwayPosition.altitude -
        halfwayPrediction.altitude,

    reconciled.correctionOffset.altitude * 0.5,

    "Halfway altitude correction"
);

console.log("PASS: Partial correction");


// TEST 6 — COMPLETE CORRECTION

const completionTime =
    UPDATE_TIME + CORRECTION_DURATION;

const correctedPosition =
    getReconciledPosition(
        reconciled,
        completionTime
    );

const predictedPosition =
    predictAircraftPosition(
        updatedFlight,
        completionTime
    );

assertApproximatelyEqual(
    correctedPosition.latitude,
    predictedPosition.latitude,
    "Corrected latitude"
);

assertApproximatelyEqual(
    correctedPosition.longitude,
    predictedPosition.longitude,
    "Corrected longitude"
);

assertApproximatelyEqual(
    correctedPosition.altitude,
    predictedPosition.altitude,
    "Corrected altitude"
);

console.log("PASS: Complete correction");


// TEST 7 — INTERRUPTED CORRECTION

const interruptTime =
    UPDATE_TIME + CORRECTION_DURATION / 2;

const interruptingFlight: Flight = {

    ...updatedFlight,

    latitude: 26.52,
    longitude: 81.26,

    timePosition: interruptTime,
    lastContact: interruptTime,
    snapshotTime: interruptTime,
};

const beforeInterrupt =
    getReconciledPosition(
        reconciled,
        interruptTime
    );

const interrupted = reconcileAircraft(
    reconciled,
    interruptingFlight,
    interruptTime
);

const afterInterrupt =
    getReconciledPosition(
        interrupted,
        interruptTime
    );

assertApproximatelyEqual(
    afterInterrupt.latitude,
    beforeInterrupt.latitude,
    "Interrupted latitude correction"
);

assertApproximatelyEqual(
    afterInterrupt.longitude,
    beforeInterrupt.longitude,
    "Interrupted longitude correction"
);

assertApproximatelyEqual(
    afterInterrupt.altitude,
    beforeInterrupt.altitude,
    "Interrupted altitude correction"
);

console.log("PASS: Interrupted correction continuity");


// TEST 8 — NEW AIRCRAFT

const initialMap = reconcileFlightSnapshot(
    new Map(),
    [originalFlight],
    START_TIME
);

const secondFlight: Flight = {

    ...updatedFlight,

    icao24: "885118",
    callsign: "TEST002",
};

const expandedMap = reconcileFlightSnapshot(
    initialMap,
    [updatedFlight, secondFlight],
    UPDATE_TIME
);

assert.equal(expandedMap.size, 2);

assert.ok(expandedMap.has("80162f"));
assert.ok(expandedMap.has("885118"));

console.log("PASS: New aircraft added");


// TEST 9 — AIRCRAFT REMOVAL

const reducedMap = reconcileFlightSnapshot(
    expandedMap,
    [secondFlight],
    UPDATE_TIME + 1
);

assert.equal(reducedMap.size, 1);

assert.ok(!reducedMap.has("80162f"));
assert.ok(reducedMap.has("885118"));

console.log("PASS: Missing aircraft removed");


// TEST 10 — ANTIMERIDIAN CROSSING

const westernFlight: Flight = {

    ...originalFlight,

    longitude: 179.9,
    onGround: true,
};

const easternFlight: Flight = {

    ...westernFlight,

    longitude: -179.9,

    timePosition: UPDATE_TIME,
    lastContact: UPDATE_TIME,
    snapshotTime: UPDATE_TIME,
};

const antimeridianAircraft =
    createReconciledAircraft(
        westernFlight,
        START_TIME
    );

const antimeridianCorrection =
    reconcileAircraft(
        antimeridianAircraft,
        easternFlight,
        UPDATE_TIME
    );

assertApproximatelyEqual(
    antimeridianCorrection.correctionOffset.longitude,
    -0.2,
    "Shortest longitude correction"
);

const antimeridianPosition =
    getReconciledPosition(
        antimeridianCorrection,
        UPDATE_TIME
    );

assertApproximatelyEqual(
    antimeridianPosition.longitude,
    179.9,
    "Antimeridian continuity"
);

console.log("PASS: Antimeridian crossing");


// FINAL REPORT

console.log(
    "\nAll 10 reconciliation tests passed."
);