// EARTH CONSTANTS

export const EARTH_RADIUS = 5;

export const EARTH_REAL_RADIUS_METERS = 6371000;


// INTERFACES

export interface GeographicPosition {
    latitude: number;
    longitude: number;
    altitude: number;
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


// GEOGRAPHIC TO CARTESIAN

export function latLonToCartesian(

    latitude: number,

    longitude: number,

    altitudeMeters = 0

): [number, number, number] {

    const lat = degreesToRadians(latitude);

    const lon = degreesToRadians(longitude);


    const radius = EARTH_RADIUS * (

        1 + altitudeMeters /
        EARTH_REAL_RADIUS_METERS

    );


    return [

        radius *
        Math.cos(lat) *
        Math.sin(lon),

        radius *
        Math.sin(lat),

        radius *
        Math.cos(lat) *
        Math.cos(lon),

    ];

}


// CARTESIAN TO GEOGRAPHIC

export function cartesianToLatLon(

    x: number,

    y: number,

    z: number

): GeographicPosition {

    const radius = Math.hypot(x, y, z);


    // EARTH CENTER HAS NO GEOGRAPHIC COORDINATE

    if (!Number.isFinite(radius) || radius === 0) {

        throw new Error(
            "Invalid Cartesian position"
        );

    }


    // CALCULATE LATITUDE

    const latitude = radiansToDegrees(

        Math.asin(

            Math.max(
                -1,
                Math.min(1, y / radius)
            )

        )

    );


    // CALCULATE LONGITUDE

    const longitude = radiansToDegrees(

        Math.atan2(x, z)

    );


    // CALCULATE REAL-WORLD ALTITUDE

    const altitude = (

        radius / EARTH_RADIUS - 1

    ) * EARTH_REAL_RADIUS_METERS;


    return {

        latitude,

        longitude,

        altitude,

    };

}