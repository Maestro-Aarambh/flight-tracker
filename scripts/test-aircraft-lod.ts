import assert from "node:assert/strict";

import {
    calculateProjectedAircraftSize,
    selectAircraftLOD,
    AIRCRAFT_LOD_CONFIG,
    type AircraftLOD,
} from "../lib/aircraft-lod";


// CONFIGURATION

const EPSILON = 0.000001;


// TEST 1 — SMALL AIRCRAFT

assert.equal(
    selectAircraftLOD(5),
    "low"
);

console.log("PASS: Small aircraft uses low-poly geometry");


// TEST 2 — LARGE AIRCRAFT

assert.equal(
    selectAircraftLOD(28),
    "detailed"
);

console.log("PASS: Large aircraft uses detailed geometry");


// TEST 3 — LOWER THRESHOLD

assert.equal(
    selectAircraftLOD(
        AIRCRAFT_LOD_CONFIG.lowThresholdPixels,
        "detailed"
    ),
    "low"
);

console.log("PASS: Lower threshold switches to low-poly");


// TEST 4 — UPPER THRESHOLD

assert.equal(
    selectAircraftLOD(
        AIRCRAFT_LOD_CONFIG.highThresholdPixels,
        "low"
    ),
    "detailed"
);

console.log("PASS: Upper threshold switches to detailed");


// TEST 5 — LOW-POLY HYSTERESIS

assert.equal(
    selectAircraftLOD(16, "low"),
    "low"
);

console.log("PASS: Low-poly geometry retained in transition zone");


// TEST 6 — DETAILED HYSTERESIS

assert.equal(
    selectAircraftLOD(14, "detailed"),
    "detailed"
);

console.log("PASS: Detailed geometry retained in transition zone");


// TEST 7 — INITIAL LOD SELECTION

assert.equal(
    selectAircraftLOD(14),
    "low"
);

assert.equal(
    selectAircraftLOD(15),
    "detailed"
);

assert.equal(
    selectAircraftLOD(16),
    "detailed"
);

console.log("PASS: Initial LOD selection");


// TEST 8 — PROJECTED SIZE

const projectedSize =
    calculateProjectedAircraftSize(
        0.1,
        10,
        1000,
        1
    );

assert.ok(
    Math.abs(projectedSize - 10) < EPSILON
);

console.log("PASS: Projected size calculation");


// TEST 9 — DISTANCE EFFECT

const nearSize =
    calculateProjectedAircraftSize(
        0.1,
        5,
        1000,
        1
    );

const farSize =
    calculateProjectedAircraftSize(
        0.1,
        10,
        1000,
        1
    );

assert.ok(nearSize > farSize);

assert.ok(
    Math.abs(nearSize - farSize * 2) <
    EPSILON
);

console.log("PASS: Projected size decreases with distance");


// TEST 10 — MODEL SCALE EFFECT

const smallModel =
    calculateProjectedAircraftSize(
        0.05,
        10,
        1000,
        1
    );

const largeModel =
    calculateProjectedAircraftSize(
        0.1,
        10,
        1000,
        1
    );

assert.ok(
    Math.abs(largeModel - smallModel * 2) <
    EPSILON
);

console.log("PASS: Projected size responds to model scale");


// TEST 11 — INVALID PROJECTION INPUTS

assert.ok(
    Number.isNaN(
        calculateProjectedAircraftSize(
            0.1,
            0,
            1000,
            1
        )
    )
);

assert.ok(
    Number.isNaN(
        calculateProjectedAircraftSize(
            0.1,
            -10,
            1000,
            1
        )
    )
);

assert.ok(
    Number.isNaN(
        calculateProjectedAircraftSize(
            0.1,
            10,
            0,
            1
        )
    )
);

assert.ok(
    Number.isNaN(
        calculateProjectedAircraftSize(
            0.1,
            10,
            1000,
            0
        )
    )
);

assert.equal(
    selectAircraftLOD(Number.NaN, "low"),
    "low"
);

assert.equal(
    selectAircraftLOD(Number.NaN, "detailed"),
    "detailed"
);

assert.equal(
    selectAircraftLOD(Number.NaN),
    "detailed"
);

console.log("PASS: Invalid projection handled conservatively");


// TEST 12 — NO FLICKERING

let lod: AircraftLOD = "low";

const sizes = [
    14.9,
    15.1,
    14.8,
    15.2,
    14.7,
    15.3,
];

for (const size of sizes) {

    lod = selectAircraftLOD(size, lod);

    assert.equal(lod, "low");
}

lod = selectAircraftLOD(19, lod);

assert.equal(lod, "detailed");

for (const size of sizes) {

    lod = selectAircraftLOD(size, lod);

    assert.equal(lod, "detailed");
}

lod = selectAircraftLOD(11, lod);

assert.equal(lod, "low");

console.log("PASS: Hysteresis prevents geometry flickering");


// TEST 13 — FULL ZOOM CYCLE

lod = "low";

let transitions = 0;

for (let size = 5; size <= 28; size += 0.1) {

    const nextLOD =
        selectAircraftLOD(size, lod);

    if (nextLOD !== lod) {
        transitions++;
    }

    lod = nextLOD;
}

assert.equal(lod, "detailed");

assert.equal(transitions, 1);

for (let size = 28; size >= 5; size -= 0.1) {

    const nextLOD =
        selectAircraftLOD(size, lod);

    if (nextLOD !== lod) {
        transitions++;
    }

    lod = nextLOD;
}

assert.equal(lod, "low");

assert.equal(transitions, 2);

console.log("PASS: Complete zoom cycle");


// FINAL REPORT

console.log(
    "\nAll 13 aircraft LOD selection tests passed."
);