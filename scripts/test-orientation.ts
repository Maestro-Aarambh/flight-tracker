import assert from "node:assert/strict";

import {
    Quaternion,
    Vector3,
} from "three";

import {
    createAircraftOrientationContext,
    updateAircraftQuaternion,
    getAircraftQuaternion,
} from "../lib/orientation";


// CONFIGURATION

const EPSILON = 0.000001;

const context =
    createAircraftOrientationContext();

const target = new Quaternion();

const modelForward = new Vector3(0, 0, 1);

const modelUp = new Vector3(0, 1, 0);


// VECTOR ASSERTION

function assertVector(

    actual: Vector3,

    expected: Vector3

): void {

    assert.ok(

        actual.distanceTo(expected) < EPSILON,

        `Expected ${expected.toArray()}, ` +
        `received ${actual.toArray()}`

    );

}


// TEST 1 — NORTH AT EQUATOR

updateAircraftQuaternion(

    context,

    0,

    0,

    0,

    target

);

assertVector(

    modelForward.clone().applyQuaternion(target),

    new Vector3(0, 1, 0)

);

console.log("PASS: North-facing orientation");


// TEST 2 — EAST AT EQUATOR

updateAircraftQuaternion(

    context,

    0,

    0,

    90,

    target

);

assertVector(

    modelForward.clone().applyQuaternion(target),

    new Vector3(1, 0, 0)

);

console.log("PASS: East-facing orientation");


// TEST 3 — SOUTH AT EQUATOR

updateAircraftQuaternion(

    context,

    0,

    0,

    180,

    target

);

assertVector(

    modelForward.clone().applyQuaternion(target),

    new Vector3(0, -1, 0)

);

console.log("PASS: South-facing orientation");


// TEST 4 — WEST AT EQUATOR

updateAircraftQuaternion(

    context,

    0,

    0,

    270,

    target

);

assertVector(

    modelForward.clone().applyQuaternion(target),

    new Vector3(-1, 0, 0)

);

console.log("PASS: West-facing orientation");


// TEST 5 — MODEL UP DIRECTION

updateAircraftQuaternion(

    context,

    0,

    0,

    45,

    target

);

assertVector(

    modelUp.clone().applyQuaternion(target),

    new Vector3(0, 0, 1)

);

console.log("PASS: Model up direction");


// TEST 6 — NORMALIZED QUATERNION

updateAircraftQuaternion(

    context,

    28.5,

    81,

    125,

    target

);

assert.ok(

    Math.abs(target.length() - 1) < EPSILON

);

console.log("PASS: Normalized quaternion");


// TEST 7 — OUTPUT OBJECT REUSE

const result = updateAircraftQuaternion(

    context,

    51.5,

    -0.12,

    270,

    target

);

assert.strictEqual(result, target);

console.log("PASS: Quaternion object reused");


// TEST 8 — CONTEXT OBJECT REUSE

const originalUp = context.up;

const originalMatrix = context.rotationMatrix;

for (let i = 0; i < 1000; i++) {

    updateAircraftQuaternion(

        context,

        28.5,

        81,

        i % 360,

        target

    );

}

assert.strictEqual(context.up, originalUp);

assert.strictEqual(

    context.rotationMatrix,

    originalMatrix

);

console.log("PASS: Context objects reused");


// TEST 9 — BACKWARD COMPATIBILITY

const oldInterface = getAircraftQuaternion(

    28.5,

    81,

    90

);

updateAircraftQuaternion(

    context,

    28.5,

    81,

    90,

    target

);

assert.ok(

    1 - Math.abs(oldInterface.dot(target)) <
    EPSILON

);

console.log("PASS: Backward-compatible interface");


// TEST 10 — DIFFERENT GEOGRAPHIC REGIONS

const locations = [

    [28.5, 81],

    [51.5, -0.12],

    [-33.86, 151.21],

    [0, 179.9],

    [89.9, 0],

    [-89.9, 0],

];

for (const [latitude, longitude] of locations) {

    for (const heading of [0, 90, 180, 270]) {

        updateAircraftQuaternion(

            context,

            latitude,

            longitude,

            heading,

            target

        );

        assert.ok(

            Math.abs(target.length() - 1) <
            EPSILON

        );

        const forward = modelForward

            .clone()

            .applyQuaternion(target);

        const up = modelUp

            .clone()

            .applyQuaternion(target);

        assert.ok(

            Math.abs(forward.dot(up)) <
            EPSILON

        );

    }

}

console.log("PASS: Geographic orientation stability");


// FINAL REPORT

console.log(

    "\nAll 10 aircraft orientation tests passed."

);