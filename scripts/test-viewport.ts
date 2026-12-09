import assert from "node:assert/strict";

import {
    intersectRayWithEarth,
} from "../lib/viewport";

import {
    cartesianToLatLon,
    latLonToCartesian,
    EARTH_RADIUS,
} from "../lib/geo";


const EPSILON = 0.000001;


// ASSERTION HELPER

function approximatelyEqual(

    actual: number,

    expected: number

): void {

    assert.ok(

        Math.abs(actual - expected) < EPSILON,

        `Expected ${expected}, received ${actual}`

    );

}


// TEST 1 — DIRECT INTERSECTION

const directHit = intersectRayWithEarth(

    { x: 0, y: 0, z: 15 },

    { x: 0, y: 0, z: -1 }

);

assert.ok(directHit);

approximatelyEqual(directHit.point.x, 0);

approximatelyEqual(directHit.point.y, 0);

approximatelyEqual(
    directHit.point.z,
    EARTH_RADIUS
);

approximatelyEqual(directHit.distance, 10);

console.log("PASS: Direct intersection");


// TEST 2 — MISSED RAY

const missedRay = intersectRayWithEarth(

    { x: 0, y: 0, z: 15 },

    { x: 1, y: 0, z: 0 }

);

assert.equal(missedRay, null);

console.log("PASS: Missed ray");


// TEST 3 — RAY POINTING AWAY

const backwardRay = intersectRayWithEarth(

    { x: 0, y: 0, z: 15 },

    { x: 0, y: 0, z: 1 }

);

assert.equal(backwardRay, null);

console.log("PASS: Backward ray rejected");


// TEST 4 — NON-NORMALIZED DIRECTION

const nonNormalizedHit = intersectRayWithEarth(

    { x: 0, y: 0, z: 15 },

    { x: 0, y: 0, z: -20 }

);

assert.ok(nonNormalizedHit);

approximatelyEqual(
    nonNormalizedHit.distance,
    10
);

approximatelyEqual(
    nonNormalizedHit.point.z,
    EARTH_RADIUS
);

console.log("PASS: Direction normalization");


// TEST 5 — TANGENT RAY

const tangentHit = intersectRayWithEarth(

    { x: EARTH_RADIUS, y: 0, z: 15 },

    { x: 0, y: 0, z: -1 }

);

assert.ok(tangentHit);

approximatelyEqual(
    tangentHit.point.x,
    EARTH_RADIUS
);

approximatelyEqual(tangentHit.point.z, 0);

approximatelyEqual(tangentHit.distance, 15);

console.log("PASS: Tangent intersection");


// TEST 6 — ZERO DIRECTION

const zeroDirection = intersectRayWithEarth(

    { x: 0, y: 0, z: 15 },

    { x: 0, y: 0, z: 0 }

);

assert.equal(zeroDirection, null);

console.log("PASS: Invalid direction rejected");


// TEST 7 — ORIGIN INSIDE SPHERE

const insideHit = intersectRayWithEarth(

    { x: 0, y: 0, z: 0 },

    { x: 1, y: 0, z: 0 }

);

assert.ok(insideHit);

approximatelyEqual(
    insideHit.point.x,
    EARTH_RADIUS
);

approximatelyEqual(
    insideHit.distance,
    EARTH_RADIUS
);

console.log("PASS: Inside-sphere intersection");


// TEST 8 — GEOGRAPHIC INTERSECTION

const geographicHit = intersectRayWithEarth(

    { x: 15, y: 0, z: 0 },

    { x: -1, y: 0, z: 0 }

);

assert.ok(geographicHit);

const geographic = cartesianToLatLon(

    geographicHit.point.x,

    geographicHit.point.y,

    geographicHit.point.z

);

approximatelyEqual(geographic.latitude, 0);

approximatelyEqual(geographic.longitude, 90);

approximatelyEqual(geographic.altitude, 0);

console.log("PASS: Geographic intersection");


// TEST 9 — NORTHERN INDIA VIEW

const [x, y, z] = latLonToCartesian(

    28.5,

    81

);

const indiaHit = intersectRayWithEarth(

    {

        x: x * 3,

        y: y * 3,

        z: z * 3,

    },

    {

        x: -x,

        y: -y,

        z: -z,

    }

);

assert.ok(indiaHit);

const indiaCoordinates = cartesianToLatLon(

    indiaHit.point.x,

    indiaHit.point.y,

    indiaHit.point.z

);

approximatelyEqual(
    indiaCoordinates.latitude,
    28.5
);

approximatelyEqual(
    indiaCoordinates.longitude,
    81
);

console.log("PASS: Northern India viewport");


// FINAL REPORT

console.log(
    "\nAll 9 ray-sphere intersection tests passed."
);