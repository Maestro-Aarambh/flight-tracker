import assert from "node:assert/strict";

import { Vector3 } from "three";

import {
    EARTH_RADIUS,
    latLonToCartesian,
    cartesianToLatLon,
    writeCartesianPosition,
} from "../lib/geo";


// CONFIGURATION

const EPSILON = 0.000001;

const target = {
    x: 0,
    y: 0,
    z: 0,
};


// COORDINATE ASSERTION

function assertCoordinates(

    actual: {
        x: number;
        y: number;
        z: number;
    },

    expected: [number, number, number]

): void {

    assert.ok(
        Math.abs(actual.x - expected[0]) <
        EPSILON
    );

    assert.ok(
        Math.abs(actual.y - expected[1]) <
        EPSILON
    );

    assert.ok(
        Math.abs(actual.z - expected[2]) <
        EPSILON
    );

}


// TEST 1 — EQUATOR AND PRIME MERIDIAN

writeCartesianPosition(

    0,
    0,
    0,
    target

);

assertCoordinates(

    target,

    [0, 0, EARTH_RADIUS]

);

console.log("PASS: Equator conversion");


// TEST 2 — NORTH POLE

writeCartesianPosition(

    90,
    0,
    0,
    target

);

assertCoordinates(

    target,

    [0, EARTH_RADIUS, 0]

);

console.log("PASS: North Pole conversion");


// TEST 3 — SOUTH POLE

writeCartesianPosition(

    -90,
    0,
    0,
    target

);

assertCoordinates(

    target,

    [0, -EARTH_RADIUS, 0]

);

console.log("PASS: South Pole conversion");


// TEST 4 — EASTERN LONGITUDE

writeCartesianPosition(

    0,
    90,
    0,
    target

);

assertCoordinates(

    target,

    [EARTH_RADIUS, 0, 0]

);

console.log("PASS: Eastern longitude conversion");


// TEST 5 — WESTERN LONGITUDE

writeCartesianPosition(

    0,
    -90,
    0,
    target

);

assertCoordinates(

    target,

    [-EARTH_RADIUS, 0, 0]

);

console.log("PASS: Western longitude conversion");


// TEST 6 — ALTITUDE

writeCartesianPosition(

    28.5,
    81,
    11000,
    target

);

const geographic = cartesianToLatLon(

    target.x,

    target.y,

    target.z

);

assert.ok(

    Math.abs(geographic.altitude - 11000) <
    EPSILON

);

console.log("PASS: Altitude preserved");


// TEST 7 — TARGET OBJECT REUSE

const result = writeCartesianPosition(

    51.5,
    -0.12,
    10000,
    target

);

assert.strictEqual(result, target);

console.log("PASS: Cartesian object reused");


// TEST 8 — THREE.JS VECTOR3 COMPATIBILITY

const vector = new Vector3();

const vectorResult = writeCartesianPosition(

    28.5,
    81,
    11000,
    vector

);

assert.strictEqual(vectorResult, vector);

assert.ok(vectorResult instanceof Vector3);

assertCoordinates(

    vector,

    latLonToCartesian(
        28.5,
        81,
        11000
    )

);

console.log("PASS: Vector3 compatibility");


// TEST 9 — ORIGINAL FUNCTION COMPATIBILITY

const locations = [

    [28.5, 81],

    [51.5, -0.12],

    [-33.86, 151.21],

    [0, 179.9],

    [89.9, 0],

    [-89.9, 0],

];

for (const [latitude, longitude] of locations) {

    for (const altitude of [0, 10000, 50000]) {

        writeCartesianPosition(

            latitude,

            longitude,

            altitude,

            target

        );

        assertCoordinates(

            target,

            latLonToCartesian(

                latitude,

                longitude,

                altitude

            )

        );

    }

}

console.log("PASS: Original conversion compatibility");


// TEST 10 — REPEATED TARGET REUSE

for (let i = 0; i < 10000; i++) {

    const latitude = (i % 180) - 90;

    const longitude = (i % 360) - 180;

    const result = writeCartesianPosition(

        latitude,

        longitude,

        10000,

        target

    );

    assert.strictEqual(result, target);

    assert.ok(Number.isFinite(target.x));

    assert.ok(Number.isFinite(target.y));

    assert.ok(Number.isFinite(target.z));

}

console.log("PASS: 10,000 repeated conversions");


// FINAL REPORT

console.log(

    "\nAll 10 Cartesian allocation tests passed."

);