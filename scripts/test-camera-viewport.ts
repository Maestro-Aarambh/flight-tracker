import assert from "node:assert/strict";

import { PerspectiveCamera } from "three";

import {
    sampleCameraViewport,
} from "../lib/camera-viewport";

import {
    latLonToCartesian,
    EARTH_RADIUS,
} from "../lib/geo";


// CONFIGURATION

const EPSILON = 0.000001;


// CREATE SIMULATED CAMERA

function createCamera(

    latitude: number,

    longitude: number,

    distance: number

): PerspectiveCamera {

    const camera = new PerspectiveCamera(

        45,

        16 / 9,

        0.01,

        1000

    );


    const [x, y, z] = latLonToCartesian(

        latitude,

        longitude

    );


    const scale = distance / EARTH_RADIUS;


    camera.position.set(

        x * scale,

        y * scale,

        z * scale

    );


    camera.lookAt(0, 0, 0);

    camera.updateProjectionMatrix();

    camera.updateMatrixWorld(true);


    return camera;

}


// TEST 1 — GLOBAL VIEW

const globalCamera = createCamera(

    28.5,

    81,

    15

);

const globalViewport =
    sampleCameraViewport(globalCamera);

assert.ok(globalViewport);

assert.equal(globalViewport.totalRays, 81);

assert.ok(globalViewport.successfulRays > 0);

assert.ok(globalViewport.successfulRays < 81);

console.log("PASS: Global viewport sampling");


// TEST 2 — CENTER COORDINATES

assert.ok(

    Math.abs(
        globalViewport.center.latitude - 28.5
    ) < EPSILON

);

assert.ok(

    Math.abs(
        globalViewport.center.longitude - 81
    ) < EPSILON

);

console.log("PASS: Camera center coordinates");


// TEST 3 — REGIONAL VIEW

const regionalCamera = createCamera(

    28.5,

    81,

    8

);

const regionalViewport =
    sampleCameraViewport(regionalCamera);

assert.ok(regionalViewport);

assert.ok(

    regionalViewport.successfulRays >=

    globalViewport.successfulRays

);

console.log("PASS: Regional viewport sampling");


// TEST 4 — MAXIMUM ZOOM

const closeCamera = createCamera(

    28.5,

    81,

    5.4

);

const closeViewport =
    sampleCameraViewport(closeCamera);

assert.ok(closeViewport);

assert.equal(closeViewport.successfulRays, 81);

console.log("PASS: Close-up viewport sampling");


// TEST 5 — SOUTHERN HEMISPHERE

const southernCamera = createCamera(

    -33.86,

    151.21,

    10

);

const southernViewport =
    sampleCameraViewport(southernCamera);

assert.ok(southernViewport);

assert.ok(

    Math.abs(

        southernViewport.center.latitude + 33.86

    ) < EPSILON

);

assert.ok(

    Math.abs(

        southernViewport.center.longitude - 151.21

    ) < EPSILON

);

console.log("PASS: Southern hemisphere viewport");


// TEST 6 — ANTIMERIDIAN

const antimeridianCamera = createCamera(

    15,

    179.9,

    8

);

const antimeridianViewport =
    sampleCameraViewport(antimeridianCamera);

assert.ok(antimeridianViewport);

assert.ok(

    antimeridianViewport.samples.some(

        sample =>
            sample.geographic.longitude > 0

    )

);

assert.ok(

    antimeridianViewport.samples.some(

        sample =>
            sample.geographic.longitude < 0

    )

);

console.log("PASS: Antimeridian viewport sampling");


// TEST 7 — CAMERA POINTING AWAY

const awayCamera = new PerspectiveCamera(

    45,

    16 / 9,

    0.01,

    1000

);

awayCamera.position.set(0, 0, 15);

awayCamera.lookAt(0, 0, 30);

awayCamera.updateMatrixWorld(true);

assert.equal(

    sampleCameraViewport(awayCamera),

    null

);

console.log("PASS: Camera pointing away from Earth");


// TEST 8 — SURFACE INTERSECTION VALIDATION

for (const sample of closeViewport.samples) {

    assert.ok(

        Math.abs(sample.geographic.altitude) < 0.001

    );

}

console.log("PASS: Samples lie on Earth's surface");


// PERFORMANCE AND SAMPLING REPORT

console.table([

    {

        view: "Global",

        cameraDistance: 15,

        totalRays: globalViewport.totalRays,

        successfulRays:
            globalViewport.successfulRays,

    },

    {

        view: "Regional",

        cameraDistance: 8,

        totalRays: regionalViewport.totalRays,

        successfulRays:
            regionalViewport.successfulRays,

    },

    {

        view: "Close-up",

        cameraDistance: 5.4,

        totalRays: closeViewport.totalRays,

        successfulRays:
            closeViewport.successfulRays,

    },

]);

console.log(

    "\nAll 8 camera viewport tests passed."

);