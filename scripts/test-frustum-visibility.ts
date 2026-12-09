import assert from "node:assert/strict";

import {
    PerspectiveCamera,
    Vector3,
} from "three";

import {
    createFrustumVisibilityContext,
    updateCameraFrustum,
    isAircraftInsideFrustum,
} from "../lib/frustum-visibility";


// CREATE TEST CAMERA

const camera = new PerspectiveCamera(

    45,

    16 / 9,

    0.01,

    1000

);


camera.position.set(0, 0, 15);

camera.lookAt(0, 0, 0);

camera.updateProjectionMatrix();

camera.updateMatrixWorld(true);


// CREATE VISIBILITY CONTEXT

const context =
    createFrustumVisibilityContext();


updateCameraFrustum(
    context,
    camera
);


// CONFIGURATION

const RADIUS = 0.02;


// TEST 1 — CENTER OF VIEWPORT

assert.equal(

    isAircraftInsideFrustum(

        context,

        new Vector3(0, 0, 5),

        RADIUS

    ),

    true

);

console.log("PASS: Center aircraft retained");


// TEST 2 — LEFT OF VIEWPORT

assert.equal(

    isAircraftInsideFrustum(

        context,

        new Vector3(-20, 0, 5),

        RADIUS

    ),

    false

);

console.log("PASS: Left-side aircraft culled");


// TEST 3 — RIGHT OF VIEWPORT

assert.equal(

    isAircraftInsideFrustum(

        context,

        new Vector3(20, 0, 5),

        RADIUS

    ),

    false

);

console.log("PASS: Right-side aircraft culled");


// TEST 4 — ABOVE VIEWPORT

assert.equal(

    isAircraftInsideFrustum(

        context,

        new Vector3(0, 20, 5),

        RADIUS

    ),

    false

);

console.log("PASS: Upper aircraft culled");


// TEST 5 — BELOW VIEWPORT

assert.equal(

    isAircraftInsideFrustum(

        context,

        new Vector3(0, -20, 5),

        RADIUS

    ),

    false

);

console.log("PASS: Lower aircraft culled");


// TEST 6 — BEHIND CAMERA

assert.equal(

    isAircraftInsideFrustum(

        context,

        new Vector3(0, 0, 20),

        RADIUS

    ),

    false

);

console.log("PASS: Aircraft behind camera culled");


// TEST 7 — BEYOND FAR PLANE

assert.equal(

    isAircraftInsideFrustum(

        context,

        new Vector3(0, 0, -2000),

        RADIUS

    ),

    false

);

console.log("PASS: Far-plane aircraft culled");


// TEST 8 — PARTIALLY VISIBLE AIRCRAFT

const halfViewportWidth =

    10 *

    Math.tan(

        camera.fov * Math.PI / 360

    ) *

    camera.aspect;


assert.equal(

    isAircraftInsideFrustum(

        context,

        new Vector3(

            halfViewportWidth + 0.1,

            0,

            5

        ),

        0.5

    ),

    true

);

console.log("PASS: Partially visible aircraft retained");


// TEST 9 — ROTATED CAMERA

camera.position.set(15, 0, 0);

camera.lookAt(0, 0, 0);

camera.updateMatrixWorld(true);


updateCameraFrustum(
    context,
    camera
);


assert.equal(

    isAircraftInsideFrustum(

        context,

        new Vector3(5, 0, 0),

        RADIUS

    ),

    true

);


assert.equal(

    isAircraftInsideFrustum(

        context,

        new Vector3(20, 0, 0),

        RADIUS

    ),

    false

);

console.log("PASS: Rotated camera visibility");


// TEST 10 — EARTH OCCLUSION IS SEPARATE

assert.equal(

    isAircraftInsideFrustum(

        context,

        new Vector3(-5, 0, 0),

        RADIUS

    ),

    true

);

console.log("PASS: Frustum and occlusion remain independent");


// TEST 11 — INVALID BOUNDING RADIUS

assert.equal(

    isAircraftInsideFrustum(

        context,

        new Vector3(5, 0, 0),

        -1

    ),

    true

);

console.log("PASS: Invalid bounds handled conservatively");


// FINAL REPORT

console.log(

    "\nAll 11 frustum visibility tests passed."

);