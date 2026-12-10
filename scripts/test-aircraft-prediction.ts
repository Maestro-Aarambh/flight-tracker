import assert from "node:assert/strict";

import { Vector3 } from "three";

import type {
    Flight,
} from "../lib/flight";

import {
    createReconciledAircraft,
} from "../lib/flight-reconciliation";

import {
    createAircraftPredictionState,
    invalidateAircraftPredictionState,
} from "../lib/aircraft-prediction-cache";

import {
    SIMULATION_POLICIES,
} from "../lib/prediction-scheduler";

import {
    getAircraftSchedulingPhase,
    calculateNextPredictionDeadline,
} from "../lib/prediction-stagger";

import {
    createAircraftPredictionContext,
    getPredictionRefreshReason,
    refreshAircraftPrediction,
    writeAdaptiveAircraftPosition,
    writeAircraftCartesianPrediction,
} from "../lib/aircraft-prediction";

import {
    EARTH_RADIUS,
    EARTH_REAL_RADIUS_METERS,
} from "../lib/geo";


// MATHEMATICAL TELEMETRY TEST FIXTURE

const flight: Flight = {

    icao24: "80162f",

    callsign: "TEST001",

    originCountry: "India",

    latitude: 26.5,

    longitude: 81.2,

    baroAltitudeMeters: 10_000,

    geoAltitudeMeters: 10_000,

    velocityMps: 250,

    trueTrackDegrees: 90,

    verticalRateMps: 0,

    onGround: false,

    timePosition: 1000,

    lastContact: 1000,

    sensors: null,

    squawk: null,

    spi: false,

    positionSource: 0,

    snapshotTime: 1000,

};


// REUSABLE TEST OBJECTS

const aircraft =
    createReconciledAircraft(
        flight,
        1000
    );

const context =
    createAircraftPredictionContext();

const state =
    createAircraftPredictionState(
        flight.icao24
    );


// SIMULATION POLICIES

const globalPolicy =
    SIMULATION_POLICIES.global;

const regionalPolicy =
    SIMULATION_POLICIES.regional;


// STAGGERED SCHEDULING CONFIGURATION

const schedulingPhase =
    getAircraftSchedulingPhase(
        flight.icao24
    );


const firstDeadline =
    calculateNextPredictionDeadline(
        1010,
        globalPolicy.intervalSeconds,
        schedulingPhase
    );


const firstMidpoint =
    (1010 + firstDeadline) / 2;


// REUSABLE CARTESIAN TARGETS

const target = new Vector3();

const exact = new Vector3();


// DISTANCE COMPARISON IN METERS

function distanceMeters(
    a: { x: number; y: number; z: number },
    b: { x: number; y: number; z: number }
): number {

    const worldDistance = Math.hypot(
        a.x - b.x,
        a.y - b.y,
        a.z - b.z
    );

    return (
        worldDistance /
        EARTH_RADIUS *
        EARTH_REAL_RADIUS_METERS
    );

}


// TEST 1 — UNINITIALIZED STATE

assert.equal(
    getPredictionRefreshReason(
        state,
        aircraft,
        globalPolicy,
        1010
    ),
    "uninitialized"
);

console.log(
    "PASS: Uninitialized state detected"
);


// TEST 2 — INITIAL ENDPOINT GENERATION

refreshAircraftPrediction(
    context,
    state,
    aircraft,
    globalPolicy,
    1010
);

assert.equal(
    state.initialized,
    true
);

assert.strictEqual(
    state.sourceAircraft,
    aircraft
);

assert.strictEqual(
    state.policy,
    globalPolicy
);

assert.equal(
    state.startTimeSeconds,
    1010
);

assert.equal(
    state.endTimeSeconds,
    firstDeadline
);

assert.equal(
    state.nextRefreshTimeSeconds,
    firstDeadline
);

assert.ok(
    state.endTimeSeconds >
    state.startTimeSeconds
);

assert.ok(
    state.endTimeSeconds -
    state.startTimeSeconds <=
    globalPolicy.intervalSeconds + 1e-6
);

console.log(
    "PASS: Initial staggered endpoint generation"
);


// TEST 3 — AIRCRAFT ENDPOINTS MOVE

assert.ok(
    distanceMeters(
        state.startPosition,
        state.endPosition
    ) > 0
);

console.log(
    "PASS: Moving aircraft endpoints"
);


// TEST 4 — START ENDPOINT ACCURACY

writeAircraftCartesianPrediction(
    context,
    aircraft,
    1010,
    exact
);

assert.ok(
    distanceMeters(
        state.startPosition,
        exact
    ) < 1e-6
);

console.log(
    "PASS: Exact start endpoint"
);


// TEST 5 — END ENDPOINT ACCURACY

writeAircraftCartesianPrediction(
    context,
    aircraft,
    firstDeadline,
    exact
);

assert.ok(
    distanceMeters(
        state.endPosition,
        exact
    ) < 1e-6
);

console.log(
    "PASS: Exact staggered future endpoint"
);


// TEST 6 — VALID CACHE REUSE

assert.equal(
    getPredictionRefreshReason(
        state,
        aircraft,
        globalPolicy,
        firstMidpoint
    ),
    "none"
);

console.log(
    "PASS: Valid prediction cache reused"
);


// TEST 7 — MIDPOINT ACCURACY

assert.equal(
    writeAdaptiveAircraftPosition(
        context,
        state,
        aircraft,
        globalPolicy,
        firstMidpoint,
        target
    ),
    "none"
);

writeAircraftCartesianPrediction(
    context,
    aircraft,
    firstMidpoint,
    exact
);

const midpointError =
    distanceMeters(target, exact);

assert.ok(
    midpointError < 0.01
);

console.log(
    "PASS: Interpolated midpoint accuracy"
);


// TEST 8 — EXPIRATION DETECTION

assert.equal(
    getPredictionRefreshReason(
        state,
        aircraft,
        globalPolicy,
        firstDeadline
    ),
    "expired"
);

console.log(
    "PASS: Expired staggered prediction detected"
);


// TEST 9 — AUTOMATIC REFRESH

assert.equal(
    writeAdaptiveAircraftPosition(
        context,
        state,
        aircraft,
        globalPolicy,
        firstDeadline,
        target
    ),
    "expired"
);

assert.equal(
    state.startTimeSeconds,
    firstDeadline
);


// VERIFY NEXT ALIGNED DEADLINE

const secondDeadline =
    calculateNextPredictionDeadline(
        firstDeadline,
        globalPolicy.intervalSeconds,
        schedulingPhase
    );

assert.equal(
    state.endTimeSeconds,
    secondDeadline
);

assert.equal(
    state.nextRefreshTimeSeconds,
    secondDeadline
);

assert.ok(
    state.endTimeSeconds >
    firstDeadline
);

console.log(
    "PASS: Automatic aligned endpoint refresh"
);


// TEST 10 — POSITION OBJECT REUSE

const startReference =
    state.startPosition;

const endReference =
    state.endPosition;

refreshAircraftPrediction(
    context,
    state,
    aircraft,
    globalPolicy,
    1011
);

assert.strictEqual(
    state.startPosition,
    startReference
);

assert.strictEqual(
    state.endPosition,
    endReference
);

console.log(
    "PASS: Prediction endpoint object reuse"
);


// TEST 11 — TELEMETRY INVALIDATION

const updatedFlight: Flight = {

    ...flight,

    longitude: 81.25,

    timePosition: 1012,

    lastContact: 1012,

    snapshotTime: 1012,

};


const updatedAircraft =
    createReconciledAircraft(
        updatedFlight,
        1012
    );

assert.equal(
    getPredictionRefreshReason(
        state,
        updatedAircraft,
        globalPolicy,
        1012
    ),
    "telemetryChanged"
);

console.log(
    "PASS: New telemetry invalidates cache"
);


// TEST 12 — UPDATED SOURCE STORED

assert.equal(
    writeAdaptiveAircraftPosition(
        context,
        state,
        updatedAircraft,
        globalPolicy,
        1012,
        target
    ),
    "telemetryChanged"
);

assert.strictEqual(
    state.sourceAircraft,
    updatedAircraft
);

assert.equal(
    state.startTimeSeconds,
    1012
);

console.log(
    "PASS: Updated telemetry source stored"
);


// TEST 13 — SIMULATION POLICY CHANGE

assert.equal(
    getPredictionRefreshReason(
        state,
        updatedAircraft,
        regionalPolicy,
        1012.01
    ),
    "policyChanged"
);

console.log(
    "PASS: Simulation policy invalidation"
);


// TEST 14 — NEW SIMULATION INTERVAL

assert.equal(
    writeAdaptiveAircraftPosition(
        context,
        state,
        updatedAircraft,
        regionalPolicy,
        1012.01,
        target
    ),
    "policyChanged"
);


// CALCULATE DEADLINE FOR NEW POLICY

const expectedDeadline =
    calculateNextPredictionDeadline(
        1012.01,
        regionalPolicy.intervalSeconds,
        schedulingPhase
    );

assert.equal(
    state.endTimeSeconds,
    expectedDeadline
);

assert.equal(
    state.nextRefreshTimeSeconds,
    expectedDeadline
);

assert.ok(
    state.endTimeSeconds >
    state.startTimeSeconds
);

assert.ok(
    state.endTimeSeconds -
    state.startTimeSeconds <=
    regionalPolicy.intervalSeconds + 1e-6
);

assert.strictEqual(
    state.policy,
    regionalPolicy
);

console.log(
    "PASS: New staggered simulation interval applied"
);


// TEST 15 — BACKWARDS CLOCK

assert.equal(
    getPredictionRefreshReason(
        state,
        updatedAircraft,
        regionalPolicy,
        1011
    ),
    "clockReversed"
);

console.log(
    "PASS: Backwards clock detected"
);


// TEST 16 — CORRUPTED CACHE WINDOW

state.endTimeSeconds =
    state.startTimeSeconds;

assert.equal(
    getPredictionRefreshReason(
        state,
        updatedAircraft,
        regionalPolicy,
        1012.02
    ),
    "invalidWindow"
);

console.log(
    "PASS: Invalid cache window detected"
);


// TEST 17 — MANUAL INVALIDATION

invalidateAircraftPredictionState(
    state
);

assert.equal(
    getPredictionRefreshReason(
        state,
        updatedAircraft,
        regionalPolicy,
        1013
    ),
    "uninitialized"
);

console.log(
    "PASS: Manual invalidation respected"
);


// TEST 18 — STATIONARY AIRCRAFT

const stationaryAircraft =
    createReconciledAircraft(
        {
            ...flight,
            velocityMps: 0,
        },
        1000
    );

refreshAircraftPrediction(
    context,
    state,
    stationaryAircraft,
    globalPolicy,
    1010
);

assert.ok(
    distanceMeters(
        state.startPosition,
        state.endPosition
    ) < 1e-6
);

console.log(
    "PASS: Stationary aircraft remains stationary"
);


// TEST 19 — GROUNDED AIRCRAFT

const groundedAircraft =
    createReconciledAircraft(
        {
            ...flight,
            onGround: true,
        },
        1000
    );

refreshAircraftPrediction(
    context,
    state,
    groundedAircraft,
    globalPolicy,
    1010
);

assert.ok(
    distanceMeters(
        state.startPosition,
        state.endPosition
    ) < 1e-6
);

console.log(
    "PASS: Grounded aircraft remains stationary"
);


// TEST 20 — MAXIMUM PREDICTION HORIZON

refreshAircraftPrediction(
    context,
    state,
    aircraft,
    globalPolicy,
    1070
);

assert.ok(
    distanceMeters(
        state.startPosition,
        state.endPosition
    ) < 1e-6
);

console.log(
    "PASS: Maximum prediction horizon preserved"
);


// TEST 21 — ANTIMERIDIAN CROSSING

const crossingAircraft =
    createReconciledAircraft(
        {
            ...flight,
            latitude: 0,
            longitude: 179.9999,
        },
        1000
    );


// CHOOSE A WINDOW THAT ACTUALLY
// SPANS THE ANTIMERIDIAN CROSSING

const crossingTime =
    1000 +
    (
        0.0001 *
        Math.PI / 180 *
        EARTH_REAL_RADIUS_METERS
    ) / 250;


// DETERMINE THE ALIGNED DEADLINE
// AFTER THE CROSSING

const crossingDeadline =
    calculateNextPredictionDeadline(
        crossingTime,
        globalPolicy.intervalSeconds,
        schedulingPhase
    );


// CHOOSE A START TIME BEFORE
// THE CROSSING AND AFTER OBSERVATION

const crossingStart = Math.max(
    1000,
    crossingDeadline -
    globalPolicy.intervalSeconds
);


refreshAircraftPrediction(
    context,
    state,
    crossingAircraft,
    globalPolicy,
    crossingStart
);


// USE ACTUAL GENERATED WINDOW

const crossingMidpoint =
    (
        state.startTimeSeconds +
        state.endTimeSeconds
    ) / 2;


// CONFIRM THE ENDPOINTS SPAN
// OPPOSITE SIDES OF THE ANTIMERIDIAN

assert.ok(
    state.startPosition.x *
    state.endPosition.x <= 0
);

assert.equal(
    writeAdaptiveAircraftPosition(
        context,
        state,
        crossingAircraft,
        globalPolicy,
        crossingMidpoint,
        target
    ),
    "none"
);

writeAircraftCartesianPrediction(
    context,
    crossingAircraft,
    crossingMidpoint,
    exact
);

const antimeridianError =
    distanceMeters(target, exact);

assert.ok(
    antimeridianError < 0.01
);

console.log(
    "PASS: Antimeridian interpolation"
);


// TEST 22 — INVALID TIMESTAMP

assert.throws(
    () => refreshAircraftPrediction(
        context,
        state,
        aircraft,
        globalPolicy,
        NaN
    ),
    RangeError
);

console.log(
    "PASS: Invalid timestamp rejected"
);


// TEST 23 — INVALID SIMULATION INTERVAL

assert.throws(
    () => refreshAircraftPrediction(
        context,
        state,
        aircraft,
        {
            ...globalPolicy,
            intervalSeconds: 0,
        },
        1010
    ),
    RangeError
);

console.log(
    "PASS: Invalid simulation interval rejected"
);


// TEST 24 — AIRCRAFT IDENTITY MISMATCH

const wrongState =
    createAircraftPredictionState(
        "ffffff"
    );

assert.throws(
    () => refreshAircraftPrediction(
        context,
        wrongState,
        aircraft,
        globalPolicy,
        1010
    )
);

console.log(
    "PASS: Aircraft identity mismatch rejected"
);


// TEST 25 — CONTINUOUS PREDICTION ACCURACY

const movementState =
    createAircraftPredictionState(
        flight.icao24
    );


const simulationFPS = 75;

const durationSeconds = 10;

const totalFrames =
    simulationFPS * durationSeconds;


let refreshCount = 0;

let cacheReuseCount = 0;

let maximumErrorMeters = 0;

let totalErrorMeters = 0;


for (let frame = 0; frame < totalFrames; frame++) {


    // CURRENT SIMULATED FRAME TIMESTAMP

    const time =
        1010 + frame / simulationFPS;


    // CALCULATE ADAPTIVE POSITION

    const reason =
        writeAdaptiveAircraftPosition(
            context,
            movementState,
            aircraft,
            globalPolicy,
            time,
            target
        );


    // RECORD CACHE STATISTICS

    if (reason === "none") {

        cacheReuseCount++;

    } else {

        refreshCount++;

    }


    // VERIFY ACTIVE PREDICTION WINDOW

    assert.ok(
        movementState.startTimeSeconds <= time
    );

    assert.ok(
        movementState.endTimeSeconds > time
    );

    assert.equal(
        movementState.nextRefreshTimeSeconds,
        movementState.endTimeSeconds
    );


    // COMPARE AGAINST EXISTING EXACT PREDICTION

    writeAircraftCartesianPrediction(
        context,
        aircraft,
        time,
        exact
    );


    // CALCULATE INTERPOLATION ERROR

    const error =
        distanceMeters(
            target,
            exact
        );


    maximumErrorMeters = Math.max(
        maximumErrorMeters,
        error
    );


    totalErrorMeters += error;

}


// VALIDATE COMPLETE FRAME ACCOUNTING

assert.equal(
    refreshCount + cacheReuseCount,
    totalFrames
);


// ALLOW INITIAL PARTIAL INTERVAL

assert.ok(
    refreshCount <= 52
);

assert.ok(
    cacheReuseCount >= 698
);


// PRESERVE POSITIONAL ACCURACY REQUIREMENT

assert.ok(
    maximumErrorMeters < 0.01
);

console.log(
    "PASS: Continuous staggered prediction accuracy"
);


// =============================================
// FINAL PERFORMANCE REPORT
// =============================================

const cacheHitPercentage =
    cacheReuseCount /
    totalFrames *
    100;


// TWO EXACT PREDICTIONS PER REFRESH

const exactPredictions =
    refreshCount * 2;


// EXACT PREDICTION WORKLOAD REDUCTION

const predictionReduction =
    (
        1 -
        exactPredictions /
        totalFrames
    ) * 100;


// REPORT SCHEDULING CONFIGURATION

console.table({

    aircraftIdentity:
        flight.icao24,

    schedulingPhase:
        schedulingPhase.toFixed(6),

    globalFrequencyHz:
        globalPolicy.frequencyHz,

    globalIntervalMs:
        (
            globalPolicy.intervalSeconds *
            1000
        ).toFixed(3),

    initialWindowMs:
        (
            (firstDeadline - 1010) *
            1000
        ).toFixed(3),

    firstDeadline:
        firstDeadline.toFixed(9),

    secondDeadline:
        secondDeadline.toFixed(9),

});


// REPORT PREDICTION PERFORMANCE

console.table({

    simulationFPS,

    durationSeconds,

    totalFrames,

    refreshCount,

    cacheReuseCount,

    cacheHitPercentage:
        `${cacheHitPercentage.toFixed(2)}%`,

    baselineExactPredictions:
        totalFrames,

    adaptiveExactPredictions:
        exactPredictions,

    predictionReduction:
        `${predictionReduction.toFixed(2)}%`,

    midpointErrorMeters:
        midpointError.toFixed(9),

    antimeridianErrorMeters:
        antimeridianError.toFixed(9),

    maximumErrorMeters:
        maximumErrorMeters.toFixed(9),

    averageErrorMeters:
        (
            totalErrorMeters /
            totalFrames
        ).toFixed(9),

});

console.log(
    "\nAll 25 aircraft prediction tests passed."
);