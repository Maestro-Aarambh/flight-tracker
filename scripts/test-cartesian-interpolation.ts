import assert from "node:assert/strict";

import { Vector3 } from "three";

import {
    clampInterpolationFactor,
    calculateInterpolationFactor,
    copyCartesianPosition,
    writeInterpolatedCartesianPosition,
    writeCachedAircraftPosition,
} from "../lib/cartesian-interpolation";

import {
    createAircraftPredictionState,
    invalidateAircraftPredictionState,
} from "../lib/aircraft-prediction-cache";


// FLOATING-POINT COMPARISON

function assertApproximatelyEqual(
    actual: number,
    expected: number,
    tolerance = 1e-9
): void {

    assert.ok(
        Math.abs(actual - expected) <= tolerance,
        `Expected ${actual} to equal ${expected}`
    );

}


// REUSABLE TEST POSITIONS

const start = {
    x: 10,
    y: 20,
    z: 30,
};

const end = {
    x: 20,
    y: 40,
    z: 60,
};

const target = {
    x: 0,
    y: 0,
    z: 0,
};


// TEST 1 — VALID FACTORS

for (const factor of [0, 0.25, 0.5, 0.75, 1]) {

    assert.equal(
        clampInterpolationFactor(factor),
        factor
    );

}

console.log("PASS: Valid interpolation factors");


// TEST 2 — FACTOR CLAMPING

assert.equal(clampInterpolationFactor(-1), 0);
assert.equal(clampInterpolationFactor(2), 1);

console.log("PASS: Interpolation factor clamping");


// TEST 3 — INVALID FACTORS

for (const factor of [NaN, Infinity, -Infinity]) {

    assert.equal(
        clampInterpolationFactor(factor),
        0
    );

}

console.log("PASS: Invalid interpolation factors");


// TEST 4 — TIME-BASED INTERPOLATION

assertApproximatelyEqual(
    calculateInterpolationFactor(100, 102, 101),
    0.5
);

console.log("PASS: Time-based interpolation factor");


// TEST 5 — EXACT TIME BOUNDARIES

assert.equal(
    calculateInterpolationFactor(100, 102, 100),
    0
);

assert.equal(
    calculateInterpolationFactor(100, 102, 102),
    1
);

console.log("PASS: Exact interpolation boundaries");


// TEST 6 — TIME OUTSIDE WINDOW

assert.equal(
    calculateInterpolationFactor(100, 102, 99),
    0
);

assert.equal(
    calculateInterpolationFactor(100, 102, 103),
    1
);

console.log("PASS: Time outside interpolation window");


// TEST 7 — INVALID TIME WINDOWS

assert.equal(
    calculateInterpolationFactor(100, 100, 100),
    0
);

assert.equal(
    calculateInterpolationFactor(102, 100, 101),
    0
);

assert.equal(
    calculateInterpolationFactor(NaN, 102, 101),
    0
);

assert.equal(
    calculateInterpolationFactor(100, Infinity, 101),
    0
);

assert.equal(
    calculateInterpolationFactor(100, 102, NaN),
    0
);

console.log("PASS: Invalid time windows handled");


// TEST 8 — POSITION COPYING

assert.strictEqual(
    copyCartesianPosition(start, target),
    target
);

assert.deepEqual(target, start);

console.log("PASS: Allocation-free position copying");


// TEST 9 — EXACT START POSITION

writeInterpolatedCartesianPosition(
    start,
    end,
    0,
    target
);

assert.deepEqual(target, start);

console.log("PASS: Exact start position");


// TEST 10 — EXACT END POSITION

writeInterpolatedCartesianPosition(
    start,
    end,
    1,
    target
);

assert.deepEqual(target, end);

console.log("PASS: Exact end position");


// TEST 11 — MIDPOINT

writeInterpolatedCartesianPosition(
    start,
    end,
    0.5,
    target
);

assert.deepEqual(
    target,
    { x: 15, y: 30, z: 45 }
);

console.log("PASS: Cartesian midpoint");


// TEST 12 — QUARTER POSITION

writeInterpolatedCartesianPosition(
    start,
    end,
    0.25,
    target
);

assert.deepEqual(
    target,
    { x: 12.5, y: 25, z: 37.5 }
);

console.log("PASS: Quarter interpolation");


// TEST 13 — NEGATIVE COORDINATES

writeInterpolatedCartesianPosition(
    { x: -10, y: -20, z: -30 },
    { x: 10, y: 20, z: 30 },
    0.5,
    target
);

assert.deepEqual(
    target,
    { x: 0, y: 0, z: 0 }
);

console.log("PASS: Negative Cartesian coordinates");


// TEST 14 — STATIONARY AIRCRAFT

writeInterpolatedCartesianPosition(
    start,
    start,
    0.5,
    target
);

assert.deepEqual(target, start);

console.log("PASS: Stationary aircraft interpolation");


// TEST 15 — NO ENDPOINT MUTATION

const originalStart = { ...start };
const originalEnd = { ...end };

writeInterpolatedCartesianPosition(
    start,
    end,
    0.75,
    target
);

assert.deepEqual(start, originalStart);
assert.deepEqual(end, originalEnd);

console.log("PASS: Source endpoints remain unchanged");


// TEST 16 — TARGET IDENTITY

assert.strictEqual(
    writeInterpolatedCartesianPosition(
        start,
        end,
        0.5,
        target
    ),
    target
);

console.log("PASS: Interpolation preserves target identity");


// TEST 17 — THREE.JS VECTOR COMPATIBILITY

const vector = new Vector3();

assert.strictEqual(
    writeInterpolatedCartesianPosition(
        start,
        end,
        0.5,
        vector
    ),
    vector
);

assert.equal(vector.x, 15);
assert.equal(vector.y, 30);
assert.equal(vector.z, 45);

console.log("PASS: Three.js Vector3 compatibility");


// TEST 18 — UNINITIALIZED CACHE STATE

const state =
    createAircraftPredictionState("abc123");

target.x = 100;
target.y = 200;
target.z = 300;

assert.equal(
    writeCachedAircraftPosition(
        state,
        100,
        target
    ),
    false
);

assert.deepEqual(
    target,
    { x: 100, y: 200, z: 300 }
);

console.log("PASS: Uninitialized state rejected");


// INITIALIZE MATHEMATICAL TEST FIXTURE

copyCartesianPosition(
    start,
    state.startPosition
);

copyCartesianPosition(
    end,
    state.endPosition
);

state.startTimeSeconds = 100;
state.endTimeSeconds = 100.2;
state.nextRefreshTimeSeconds = 100.2;
state.initialized = true;


// TEST 19 — CACHED POSITION INTERPOLATION

assert.equal(
    writeCachedAircraftPosition(
        state,
        100.1,
        target
    ),
    true
);

assertApproximatelyEqual(target.x, 15);
assertApproximatelyEqual(target.y, 30);
assertApproximatelyEqual(target.z, 45);

console.log("PASS: Cached aircraft position interpolation");


// TEST 20 — EXPIRED PREDICTION WINDOW

assert.equal(
    writeCachedAircraftPosition(
        state,
        101,
        target
    ),
    true
);

assert.deepEqual(target, end);

console.log("PASS: Expired window clamps to endpoint");


// TEST 21 — TIME BEFORE WINDOW

assert.equal(
    writeCachedAircraftPosition(
        state,
        99,
        target
    ),
    true
);

assert.deepEqual(target, start);

console.log("PASS: Early timestamp clamps to start");


// TEST 22 — INVALIDATED CACHE STATE

invalidateAircraftPredictionState(state);

assert.equal(
    writeCachedAircraftPosition(
        state,
        100.1,
        target
    ),
    false
);

console.log("PASS: Invalidated cache state rejected");


// TEST 23 — INVALID INITIALIZED WINDOW

state.initialized = true;
state.startTimeSeconds = 100;
state.endTimeSeconds = 100;

assert.equal(
    writeCachedAircraftPosition(
        state,
        100,
        target
    ),
    false
);

console.log("PASS: Invalid initialized window rejected");


// TEST 24 — CONTINUOUS MONOTONIC MOVEMENT

let previousX = start.x;

for (let i = 0; i <= 1000; i++) {

    writeInterpolatedCartesianPosition(
        start,
        end,
        i / 1000,
        target
    );

    assert.ok(target.x >= previousX);
    assert.ok(target.x <= end.x);

    previousX = target.x;

}

assert.equal(previousX, end.x);

console.log("PASS: Continuous monotonic movement");


// TEST 25 — GLOBAL WORKLOAD OBJECT REUSE

const population = 12_032;
const frames = 100;

const reusableTarget = new Vector3();

for (let frame = 0; frame < frames; frame++) {

    const factor =
        frame / (frames - 1);

    for (let i = 0; i < population; i++) {

        const result =
            writeInterpolatedCartesianPosition(
                start,
                end,
                factor,
                reusableTarget
            );

        assert.strictEqual(
            result,
            reusableTarget
        );

    }

}

assert.equal(reusableTarget.x, end.x);
assert.equal(reusableTarget.y, end.y);
assert.equal(reusableTarget.z, end.z);

console.log(
    "PASS: 1,203,200 repeated interpolations"
);


// REPORT

console.table({

    aircraftPopulation: population,

    simulatedFrames: frames,

    totalInterpolations:
        population * frames,

    targetObjectsAllocated: 1,

    finalX: reusableTarget.x,

    finalY: reusableTarget.y,

    finalZ: reusableTarget.z,

});

console.log(
    "\nAll 25 Cartesian interpolation tests passed."
);