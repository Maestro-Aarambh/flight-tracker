import assert from "node:assert/strict";

import {
    Quaternion,
    Vector3,
} from "three";

import {

    createCartesianOrientationContext,

    writeCartesianAircraftQuaternion,

} from "../lib/cartesian-orientation";

import {

    createAircraftOrientationContext,

    updateAircraftQuaternion,

} from "../lib/orientation";

import {

    writeCartesianPosition,

} from "../lib/geo";


// REUSABLE TEST OBJECTS

const context =
    createCartesianOrientationContext();

const originalContext =
    createAircraftOrientationContext();

const position =
    new Vector3();

const actual =
    new Quaternion();

const expected =
    new Quaternion();


// QUATERNION EQUIVALENCE
//
// q and -q represent the same rotation.

function assertEquivalentRotation(

    a: Quaternion,

    b: Quaternion,

    tolerance = 1e-8

): void {

    const similarity =
        Math.abs(a.dot(b));

    assert.ok(

        Math.abs(1 - similarity) <= tolerance,

        `Quaternion mismatch: ${similarity}`

    );

}


// COMPARE WITH ORIGINAL IMPLEMENTATION

function compareOrientation(

    latitude: number,

    longitude: number,

    track: number

): void {

    writeCartesianPosition(

        latitude,

        longitude,

        50_000,

        position

    );

    writeCartesianAircraftQuaternion(

        context,

        position,

        track,

        actual

    );

    updateAircraftQuaternion(

        originalContext,

        latitude,

        longitude,

        track,

        expected

    );

    assertEquivalentRotation(
        actual,
        expected
    );

}


// TEST 1 — EQUATOR

compareOrientation(0, 0, 0);

console.log(
    "PASS: Equatorial orientation"
);


// TEST 2 — NORTHBOUND

compareOrientation(26.5, 81.2, 0);

console.log(
    "PASS: Northbound aircraft orientation"
);


// TEST 3 — EASTBOUND

compareOrientation(26.5, 81.2, 90);

console.log(
    "PASS: Eastbound aircraft orientation"
);


// TEST 4 — SOUTHBOUND

compareOrientation(26.5, 81.2, 180);

console.log(
    "PASS: Southbound aircraft orientation"
);


// TEST 5 — WESTBOUND

compareOrientation(26.5, 81.2, 270);

console.log(
    "PASS: Westbound aircraft orientation"
);


// TEST 6 — SOUTHERN HEMISPHERE

compareOrientation(-45, 120, 135);

console.log(
    "PASS: Southern hemisphere orientation"
);


// TEST 7 — WESTERN LONGITUDE

compareOrientation(40, -100, 225);

console.log(
    "PASS: Western longitude orientation"
);


// TEST 8 — ANTIMERIDIAN

compareOrientation(10, 179.999, 90);

compareOrientation(10, -179.999, 90);

console.log(
    "PASS: Antimeridian orientation"
);


// TEST 9 — NEAR GEOGRAPHIC POLES

compareOrientation(89.9, 45, 120);

compareOrientation(-89.9, -45, 240);

console.log(
    "PASS: Near-pole orientation"
);


// TEST 10 — EXACT POLE FALLBACK

for (const pole of [5, -5]) {

    writeCartesianAircraftQuaternion(

        context,

        { x: 0, y: pole, z: 0 },

        90,

        actual

    );

    assert.ok(
        Number.isFinite(actual.x)
    );

    assert.ok(
        Number.isFinite(actual.y)
    );

    assert.ok(
        Number.isFinite(actual.z)
    );

    assert.ok(
        Number.isFinite(actual.w)
    );

    assert.ok(

        Math.abs(actual.length() - 1) < 1e-9

    );

}

console.log(
    "PASS: Exact pole fallback"
);


// TEST 11 — INVALID POSITION

writeCartesianAircraftQuaternion(

    context,

    { x: 0, y: 0, z: 0 },

    90,

    actual

);

assert.deepEqual(

    actual.toArray(),

    [0, 0, 0, 1]

);

console.log(
    "PASS: Invalid position fallback"
);


// TEST 12 — INVALID HEADING

writeCartesianPosition(
    26.5,
    81.2,
    50_000,
    position
);

writeCartesianAircraftQuaternion(

    context,

    position,

    NaN,

    actual

);

updateAircraftQuaternion(

    originalContext,

    26.5,

    81.2,

    0,

    expected

);

assertEquivalentRotation(
    actual,
    expected
);

console.log(
    "PASS: Invalid heading fallback"
);


// TEST 13 — TARGET OBJECT REUSE

assert.strictEqual(

    writeCartesianAircraftQuaternion(

        context,

        position,

        90,

        actual

    ),

    actual

);

console.log(
    "PASS: Quaternion target object reused"
);


// TEST 14 — NORMALIZED QUATERNION

assert.ok(

    Math.abs(
        actual.length() - 1
    ) < 1e-9

);

console.log(
    "PASS: Normalized aircraft quaternion"
);


// TEST 15 — POSITION REMAINS UNCHANGED

const originalPosition =
    position.clone();

writeCartesianAircraftQuaternion(

    context,

    position,

    180,

    actual

);

assert.ok(

    position.equals(originalPosition)

);

console.log(
    "PASS: Source position remains unchanged"
);


// TEST 16 — GLOBAL ORIENTATION GRID

let comparisons = 0;

for (

    let latitude = -85;

    latitude <= 85;

    latitude += 5

) {

    for (

        let longitude = -180;

        longitude < 180;

        longitude += 10

    ) {

        for (

            let heading = 0;

            heading < 360;

            heading += 45

        ) {

            compareOrientation(

                latitude,

                longitude,

                heading

            );

            comparisons++;

        }

    }

}

console.log(
    "PASS: Global orientation equivalence"
);


// TEST 17 — REPEATED ORIENTATION CALCULATIONS

const population = 12_032;

const frames = 100;

for (let frame = 0; frame < frames; frame++) {

    for (let i = 0; i < population; i++) {

        assert.strictEqual(

            writeCartesianAircraftQuaternion(

                context,

                position,

                i % 360,

                actual

            ),

            actual

        );

    }

}

console.log(
    "PASS: Repeated orientation object reuse"
);


// REPORT

console.table({

    globalOrientationComparisons:
        comparisons,

    aircraftPopulation:
        population,

    simulatedFrames:
        frames,

    repeatedOrientationCalculations:
        population * frames,

});

console.log(

    "\nAll 17 Cartesian orientation tests passed."

);