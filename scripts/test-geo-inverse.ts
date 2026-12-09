import assert from "node:assert/strict";

import {
    latLonToCartesian,
    cartesianToLatLon,
} from "../lib/geo";


const testCases = [

    {
        name: "Greenwich equator",
        latitude: 0,
        longitude: 0,
        altitude: 0,
    },

    {
        name: "Eastern hemisphere",
        latitude: 0,
        longitude: 90,
        altitude: 0,
    },

    {
        name: "Western hemisphere",
        latitude: 0,
        longitude: -90,
        altitude: 0,
    },

    {
        name: "Northern India aircraft",
        latitude: 28.5,
        longitude: 81,
        altitude: 10000,
    },

    {
        name: "Southern hemisphere aircraft",
        latitude: -33.86,
        longitude: 151.21,
        altitude: 12000,
    },

    {
        name: "Antimeridian vicinity",
        latitude: 15,
        longitude: 179.9,
        altitude: 11000,
    },

];


for (const test of testCases) {

    // FORWARD CONVERSION

    const cartesian = latLonToCartesian(

        test.latitude,

        test.longitude,

        test.altitude

    );


    // INVERSE CONVERSION

    const geographic = cartesianToLatLon(
        ...cartesian
    );


    // VALIDATE ROUND TRIP

    assert.ok(

        Math.abs(
            geographic.latitude - test.latitude
        ) < 0.000001

    );


    assert.ok(

        Math.abs(
            geographic.longitude - test.longitude
        ) < 0.000001

    );


    assert.ok(

        Math.abs(
            geographic.altitude - test.altitude
        ) < 0.001

    );


    console.log(`PASS: ${test.name}`);

}


assert.throws(

    () => cartesianToLatLon(0, 0, 0),

    /Invalid Cartesian position/

);

console.log("PASS: Invalid origin rejected");


console.log(
    "\nAll 7 geographic conversion tests passed."
);