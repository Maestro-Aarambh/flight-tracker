import assert from "node:assert/strict";

import {
    createEarthOcclusionContext,
    isAircraftOccluded,
} from "../lib/aircraft-visibility";


// SIMULATED CAMERA

const camera = {
    x: 0,
    y: 0,
    z: 15,
};

const context =
    createEarthOcclusionContext(camera);

assert.ok(context);


// TEST CONFIGURATION

const AIRCRAFT_RADIUS = 0.02;


// TEST 1 — AIRCRAFT IN FRONT OF EARTH

assert.equal(

    isAircraftOccluded(

        context,

        { x: 0, y: 0, z: 5.04 },

        AIRCRAFT_RADIUS

    ),

    false

);

console.log("PASS: Front-facing aircraft retained");


// TEST 2 — AIRCRAFT BEHIND EARTH

assert.equal(

    isAircraftOccluded(

        context,

        { x: 0, y: 0, z: -5.04 },

        AIRCRAFT_RADIUS

    ),

    true

);

console.log("PASS: Hidden aircraft culled");


// TEST 3 — AIRCRAFT OUTSIDE EARTH SILHOUETTE

assert.equal(

    isAircraftOccluded(

        context,

        { x: 6, y: 0, z: 0 },

        AIRCRAFT_RADIUS

    ),

    false

);

console.log("PASS: Aircraft outside silhouette retained");


// TEST 4 — PARTIALLY VISIBLE BOUNDING SPHERE

assert.equal(

    isAircraftOccluded(

        context,

        { x: 5, y: 0, z: 0 },

        0.5

    ),

    false

);

console.log("PASS: Partially visible aircraft retained");


// TEST 5 — CAMERA NEAR EARTH

const closeContext =
    createEarthOcclusionContext({

        x: 0,
        y: 0,
        z: 5.4,

    });

assert.ok(closeContext);


assert.equal(

    isAircraftOccluded(

        closeContext,

        { x: 0, y: 0, z: -5.04 },

        AIRCRAFT_RADIUS

    ),

    true

);

assert.equal(

    isAircraftOccluded(

        closeContext,

        { x: 0, y: 0, z: 5.04 },

        AIRCRAFT_RADIUS

    ),

    false

);

console.log("PASS: Close-up occlusion");


// TEST 6 — ROTATED CAMERA

const rotatedContext =
    createEarthOcclusionContext({

        x: 15,
        y: 0,
        z: 0,

    });

assert.ok(rotatedContext);


assert.equal(

    isAircraftOccluded(

        rotatedContext,

        { x: -5.04, y: 0, z: 0 },

        AIRCRAFT_RADIUS

    ),

    true

);

assert.equal(

    isAircraftOccluded(

        rotatedContext,

        { x: 5.04, y: 0, z: 0 },

        AIRCRAFT_RADIUS

    ),

    false

);

console.log("PASS: Rotated camera occlusion");


// TEST 7 — INVALID CAMERA

assert.equal(

    createEarthOcclusionContext({

        x: 0,
        y: 0,
        z: 0,

    }),

    null

);

console.log("PASS: Invalid camera rejected");


// TEST 8 — INVALID AIRCRAFT BOUNDS

assert.equal(

    isAircraftOccluded(

        context,

        { x: 0, y: 0, z: -5.04 },

        -1

    ),

    false

);

console.log("PASS: Invalid aircraft bounds handled");


// FINAL REPORT

console.log(
    "\nAll 8 aircraft visibility tests passed."
);