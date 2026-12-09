import assert from "node:assert/strict";

import type { Flight } from "../lib/flight";

import {
    EARTH_REAL_RADIUS_METERS,
    radiansToDegrees,
} from "../lib/geo";

import {
    predictAircraftPosition,
    writePredictedAircraftPosition,
    MAX_PREDICTION_SECONDS,
    type PredictedPosition,
} from "../lib/dead-reckoning";


// CONFIGURATION

const EPSILON = 0.000001;

const OBSERVATION_TIME = 1000;


// TEST FLIGHT

function createFlight(
    overrides: Partial<Flight> = {}
): Flight {

    return {

        icao24: "abc123",

        callsign: "TEST123",

        originCountry: "India",

        latitude: 0,

        longitude: 0,

        baroAltitudeMeters: 10000,

        geoAltitudeMeters: 11000,

        velocityMps: 250,

        trueTrackDegrees: 90,

        verticalRateMps: 0,

        onGround: false,

        timePosition: OBSERVATION_TIME,

        lastContact: OBSERVATION_TIME,

        sensors: null,

        squawk: null,

        spi: false,

        positionSource: 0,

        snapshotTime: OBSERVATION_TIME,

        ...overrides,

    };

}


// REUSABLE TARGET

const target: PredictedPosition = {

    latitude: 0,

    longitude: 0,

    altitude: 0,

};


// NUMERICAL ASSERTION

function approximatelyEqual(

    actual: number,

    expected: number

): void {

    assert.ok(

        Math.abs(actual - expected) <
        EPSILON,

        `Expected ${expected}, received ${actual}`

    );

}


// TEST 1 — ZERO ELAPSED TIME

writePredictedAircraftPosition(

    createFlight(),

    OBSERVATION_TIME,

    target

);

approximatelyEqual(target.latitude, 0);

approximatelyEqual(target.longitude, 0);

approximatelyEqual(target.altitude, 11000);

console.log("PASS: Zero elapsed time");


// TEST 2 — EASTWARD MOVEMENT

writePredictedAircraftPosition(

    createFlight(),

    OBSERVATION_TIME + 10,

    target

);

const expectedMovement =
    radiansToDegrees(

        2500 / EARTH_REAL_RADIUS_METERS

    );

approximatelyEqual(target.latitude, 0);

approximatelyEqual(

    target.longitude,

    expectedMovement

);

console.log("PASS: Eastward movement");


// TEST 3 — NORTHWARD MOVEMENT

writePredictedAircraftPosition(

    createFlight({

        trueTrackDegrees: 0,

    }),

    OBSERVATION_TIME + 10,

    target

);

approximatelyEqual(

    target.latitude,

    expectedMovement

);

approximatelyEqual(target.longitude, 0);

console.log("PASS: Northward movement");


// TEST 4 — VERTICAL MOVEMENT

writePredictedAircraftPosition(

    createFlight({

        verticalRateMps: 5,

    }),

    OBSERVATION_TIME + 10,

    target

);

approximatelyEqual(target.altitude, 11050);

console.log("PASS: Vertical movement");


// TEST 5 — GROUNDED AIRCRAFT

writePredictedAircraftPosition(

    createFlight({

        onGround: true,

        latitude: 28.5,

        longitude: 81,

    }),

    OBSERVATION_TIME + 30,

    target

);

approximatelyEqual(target.latitude, 28.5);

approximatelyEqual(target.longitude, 81);

console.log("PASS: Grounded aircraft remains stationary");


// TEST 6 — MISSING TELEMETRY

for (const overrides of [

    { velocityMps: null },

    { trueTrackDegrees: null },

    { timePosition: null },

]) {

    writePredictedAircraftPosition(

        createFlight({

            latitude: 28.5,

            longitude: 81,

            ...overrides,

        }),

        OBSERVATION_TIME + 30,

        target

    );

    approximatelyEqual(target.latitude, 28.5);

    approximatelyEqual(target.longitude, 81);

}

console.log("PASS: Missing telemetry handled");


// TEST 7 — PREDICTION LIMIT

writePredictedAircraftPosition(

    createFlight(),

    OBSERVATION_TIME + 10000,

    target

);

const maximumMovement =
    radiansToDegrees(

        250 *

        MAX_PREDICTION_SECONDS /

        EARTH_REAL_RADIUS_METERS

    );

approximatelyEqual(

    target.longitude,

    maximumMovement

);

console.log("PASS: Prediction duration clamped");


// TEST 8 — NEGATIVE ELAPSED TIME

writePredictedAircraftPosition(

    createFlight(),

    OBSERVATION_TIME - 100,

    target

);

approximatelyEqual(target.latitude, 0);

approximatelyEqual(target.longitude, 0);

console.log("PASS: Negative elapsed time clamped");


// TEST 9 — ANTIMERIDIAN CROSSING

writePredictedAircraftPosition(

    createFlight({

        longitude: 179.99,

    }),

    OBSERVATION_TIME + 30,

    target

);

assert.ok(target.longitude < 0);

assert.ok(target.longitude >= -180);

console.log("PASS: Antimeridian crossing");


// TEST 10 — ALTITUDE FALLBACK

writePredictedAircraftPosition(

    createFlight({

        geoAltitudeMeters: null,

    }),

    OBSERVATION_TIME,

    target

);

approximatelyEqual(target.altitude, 10000);

writePredictedAircraftPosition(

    createFlight({

        geoAltitudeMeters: null,

        baroAltitudeMeters: null,

    }),

    OBSERVATION_TIME,

    target

);

approximatelyEqual(target.altitude, 0);

console.log("PASS: Altitude fallback");


// TEST 11 — TARGET OBJECT REUSE

const result = writePredictedAircraftPosition(

    createFlight(),

    OBSERVATION_TIME + 20,

    target

);

assert.strictEqual(result, target);

console.log("PASS: Prediction object reused");


// TEST 12 — BACKWARD COMPATIBILITY

const flight = createFlight({

    latitude: 28.5,

    longitude: 81,

    trueTrackDegrees: 125,

    verticalRateMps: 2,

});

const originalInterface =
    predictAircraftPosition(

        flight,

        OBSERVATION_TIME + 20

    );

writePredictedAircraftPosition(

    flight,

    OBSERVATION_TIME + 20,

    target

);

approximatelyEqual(

    target.latitude,

    originalInterface.latitude

);

approximatelyEqual(

    target.longitude,

    originalInterface.longitude

);

approximatelyEqual(

    target.altitude,

    originalInterface.altitude

);

console.log("PASS: Backward-compatible interface");


// TEST 13 — REPEATED PREDICTIONS

for (let i = 0; i < 10000; i++) {

    const result =
        writePredictedAircraftPosition(

            flight,

            OBSERVATION_TIME + i / 100,

            target

        );

    assert.strictEqual(result, target);

    assert.ok(Number.isFinite(target.latitude));

    assert.ok(Number.isFinite(target.longitude));

    assert.ok(Number.isFinite(target.altitude));

}

console.log("PASS: 10,000 repeated predictions");


// FINAL REPORT

console.log(

    "\nAll 13 dead-reckoning allocation tests passed."

);