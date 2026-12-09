import assert from "node:assert/strict";

import { PerspectiveCamera } from "three";

import {
    sampleCameraViewport,
} from "../lib/camera-viewport";

import {
    calculateViewportQuery,
} from "../lib/viewport-query";

import {
    EARTH_RADIUS,
    latLonToCartesian,
} from "../lib/geo";


// CREATE TEST QUERY

function createQuery(

    latitude: number,

    longitude: number,

    distance: number

) {

    const camera = new PerspectiveCamera(

        45,

        16 / 9,

        0.01,

        1000

    );


    const [x, y, z] =
        latLonToCartesian(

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


    const viewport =
        sampleCameraViewport(camera);

    assert.ok(viewport);


    return calculateViewportQuery(

        viewport,

        distance

    );

}


// TEST 1 — GLOBAL QUERY

const globalQuery = createQuery(

    28.5,

    81,

    15

);

assert.ok(globalQuery.widthKm > 0);

assert.ok(globalQuery.heightKm > 0);

console.log("PASS: Global query");


// TEST 2 — REGIONAL QUERY

const regionalQuery = createQuery(

    28.5,

    81,

    8

);

assert.ok(

    regionalQuery.widthKm <=
    globalQuery.widthKm

);

assert.ok(

    regionalQuery.heightKm <=
    globalQuery.heightKm

);

console.log("PASS: Regional query");


// TEST 3 — CLOSE-UP QUERY

const closeQuery = createQuery(

    28.5,

    81,

    5.4

);

assert.ok(

    closeQuery.widthKm <
    regionalQuery.widthKm

);

assert.ok(

    closeQuery.heightKm <
    regionalQuery.heightKm

);

console.log("PASS: Close-up query");


// TEST 4 — ANTIMERIDIAN QUERY

const antimeridianQuery = createQuery(

    15,

    179.9,

    5.4

);

assert.ok(

    Math.abs(
        antimeridianQuery.longitude
    ) > 170

);

assert.ok(

    antimeridianQuery.widthKm < 3000

);

console.log("PASS: Antimeridian query");


// TEST 5 — SOUTHERN HEMISPHERE

const southernQuery = createQuery(

    -33.86,

    151.21,

    5.4

);

assert.ok(

    southernQuery.latitude < 0

);

console.log("PASS: Southern hemisphere query");


// TEST 6 — POLAR VIEW

const polarQuery = createQuery(

    89,

    0,

    15

);

assert.ok(

    polarQuery.latitude <=
    85.05112878

);

assert.ok(

    polarQuery.latitude >=
    -85.05112878

);

console.log("PASS: Polar query validation");


// TEST 7 — API DIMENSION LIMITS

const queries = [

    globalQuery,

    regionalQuery,

    closeQuery,

    antimeridianQuery,

    southernQuery,

    polarQuery,

];


for (const query of queries) {

    assert.ok(
        query.widthKm >= 100
    );

    assert.ok(
        query.widthKm <= 40_000
    );

    assert.ok(
        query.heightKm >= 100
    );

    assert.ok(
        query.heightKm <= 20_000
    );

    assert.ok(
        query.longitude >= -180 &&
        query.longitude <= 180
    );

    assert.ok(
        query.latitude >= -85.05112878 &&
        query.latitude <= 85.05112878
    );

}

console.log("PASS: API query limits");


// FINAL REPORT

console.table([

    {
        view: "Global",
        ...globalQuery,
    },

    {
        view: "Regional",
        ...regionalQuery,
    },

    {
        view: "Close-up",
        ...closeQuery,
    },

    {
        view: "Antimeridian",
        ...antimeridianQuery,
    },

    {
        view: "Southern",
        ...southernQuery,
    },

    {
        view: "Polar",
        ...polarQuery,
    },

]);

console.log(

    "\nAll 7 viewport query tests passed."

);