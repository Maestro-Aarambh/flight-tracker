// EARTH CONSTANTS

export const EARTH_RADIUS = 5;

export const EARTH_REAL_RADIUS_METERS =
    6_371_000;


// INTERFACES

export interface GeographicPosition {

    latitude: number;

    longitude: number;

    altitude: number;

}


export interface CartesianPosition {

    x: number;

    y: number;

    z: number;

}


// ANGLE CONVERSION

export function degreesToRadians(
    degrees: number
): number {

    return degrees * Math.PI / 180;

}


export function radiansToDegrees(
    radians: number
): number {

    return radians * 180 / Math.PI;

}


// ALLOCATION-FREE GEOGRAPHIC CONVERSION

export function writeCartesianPosition<
    T extends CartesianPosition
>(

    latitude: number,

    longitude: number,

    altitudeMeters: number,

    target: T

): T {


    // CONVERT ANGLES

    const lat = degreesToRadians(latitude);

    const lon = degreesToRadians(longitude);


    // CALCULATE SCENE RADIUS

    const radius = EARTH_RADIUS * (

        1 +

        altitudeMeters /
        EARTH_REAL_RADIUS_METERS

    );


    // REUSE TRIGONOMETRIC VALUES

    const cosLat = Math.cos(lat);

    const sinLat = Math.sin(lat);

    const cosLon = Math.cos(lon);

    const sinLon = Math.sin(lon);


    // WRITE INTO EXISTING OBJECT

    target.x =
        radius * cosLat * sinLon;

    target.y =
        radius * sinLat;

    target.z =
        radius * cosLat * cosLon;


    return target;

}


// ORIGINAL GEOGRAPHIC CONVERSION
//
// Preserved for compatibility with existing
// viewport calculations and tests.

export function latLonToCartesian(

    latitude: number,

    longitude: number,

    altitudeMeters = 0

): [number, number, number] {


    const lat = degreesToRadians(latitude);

    const lon = degreesToRadians(longitude);


    const radius = EARTH_RADIUS * (

        1 +

        altitudeMeters /
        EARTH_REAL_RADIUS_METERS

    );


    const cosLat = Math.cos(lat);


    return [

        radius * cosLat * Math.sin(lon),

        radius * Math.sin(lat),

        radius * cosLat * Math.cos(lon),

    ];

}


// INVERSE GEOGRAPHIC CONVERSION

export function cartesianToLatLon(

    x: number,

    y: number,

    z: number

): GeographicPosition {


    const radius = Math.hypot(x, y, z);


    if (

        !Number.isFinite(radius) ||

        radius === 0

    ) {

        throw new Error(
            "Invalid Cartesian position"
        );

    }


    // LATITUDE

    const latitude = radiansToDegrees(

        Math.asin(

            Math.max(

                -1,

                Math.min(1, y / radius)

            )

        )

    );


    // LONGITUDE

    const longitude = radiansToDegrees(

        Math.atan2(x, z)

    );


    // ALTITUDE IN REAL-WORLD METRES

    const altitude = (

        radius / EARTH_RADIUS - 1

    ) * EARTH_REAL_RADIUS_METERS;


    return {

        latitude,

        longitude,

        altitude,

    };

}