import type {
    CameraViewport,
} from "./camera-viewport";

import {
    EARTH_RADIUS,
    EARTH_REAL_RADIUS_METERS,
    degreesToRadians,
    radiansToDegrees,
} from "./geo";


// CONFIGURATION

const EARTH_RADIUS_KM =
    EARTH_REAL_RADIUS_METERS / 1000;

const PADDING_FACTOR = 1.25;

const MIN_QUERY_SIZE_KM = 100;

const MAX_QUERY_WIDTH_KM = 40_000;

const MAX_QUERY_HEIGHT_KM = 20_000;

const MAX_REDIS_LATITUDE = 85.05112878;


// INTERFACES

export interface ViewportQuery {

    longitude: number;

    latitude: number;

    widthKm: number;

    heightKm: number;

}


// UTILITY FUNCTIONS

function clamp(
    value: number,
    minimum: number,
    maximum: number
): number {

    return Math.min(
        Math.max(value, minimum),
        maximum
    );

}


function normalizeLongitude(
    longitude: number
): number {

    return (
        (longitude + 180) % 360 + 360
    ) % 360 - 180;

}


// ANGULAR DISTANCE

function degreesToKilometres(
    degrees: number
): number {

    return (
        degreesToRadians(degrees) *
        EARTH_RADIUS_KM
    );

}


// CALCULATE VIEWPORT QUERY

export function calculateViewportQuery(

    viewport: CameraViewport,

    cameraDistance: number

): ViewportQuery {

    if (
        !Number.isFinite(cameraDistance) ||
        cameraDistance <= EARTH_RADIUS
    ) {

        throw new Error(
            "Invalid camera distance"
        );

    }

    const centerLatitude =
        viewport.center.latitude;

    const centerLongitude =
        viewport.center.longitude;


    // INITIAL ANGULAR BOUNDARIES

    let minLatitude = centerLatitude;

    let maxLatitude = centerLatitude;

    let minLongitudeOffset = 0;

    let maxLongitudeOffset = 0;


    // EXTRACT GEOGRAPHIC SAMPLE BOUNDS

    for (const sample of viewport.samples) {

        const { latitude, longitude } =
            sample.geographic;


        // LATITUDE BOUNDS

        minLatitude = Math.min(
            minLatitude,
            latitude
        );

        maxLatitude = Math.max(
            maxLatitude,
            latitude
        );


        // LONGITUDE RELATIVE TO VIEWPORT CENTER

        const longitudeOffset =
            normalizeLongitude(

                longitude - centerLongitude

            );

        minLongitudeOffset = Math.min(
            minLongitudeOffset,
            longitudeOffset
        );

        maxLongitudeOffset = Math.max(
            maxLongitudeOffset,
            longitudeOffset
        );

    }


    // HORIZON FALLBACK
    //
    // Sparse viewport samples can underestimate
    // the visible region when rays miss Earth.

    if (
        viewport.successfulRays <
        viewport.totalRays
    ) {

        const horizonAngle = Math.acos(

            EARTH_RADIUS / cameraDistance

        );

        const horizonDegrees =
            radiansToDegrees(horizonAngle);


        // CONSERVATIVE LATITUDE BOUNDS

        minLatitude = Math.min(

            minLatitude,

            centerLatitude - horizonDegrees

        );

        maxLatitude = Math.max(

            maxLatitude,

            centerLatitude + horizonDegrees

        );


        // DETERMINE WHETHER A POLE IS INCLUDED

        if (

            minLatitude <= -90 ||

            maxLatitude >= 90

        ) {

            minLongitudeOffset = -180;

            maxLongitudeOffset = 180;

        } else {

            const longitudeExtent =
                radiansToDegrees(

                    Math.asin(

                        clamp(

                            Math.sin(horizonAngle) /

                            Math.cos(
                                degreesToRadians(
                                    centerLatitude
                                )
                            ),

                            -1,

                            1

                        )

                    )

                );

            minLongitudeOffset = Math.min(

                minLongitudeOffset,

                -longitudeExtent

            );

            maxLongitudeOffset = Math.max(

                maxLongitudeOffset,

                longitudeExtent

            );

        }

    }


    // CLAMP TO REDIS GEOSPATIAL LIMITS

    minLatitude = clamp(

        minLatitude,

        -MAX_REDIS_LATITUDE,

        MAX_REDIS_LATITUDE

    );

    maxLatitude = clamp(

        maxLatitude,

        -MAX_REDIS_LATITUDE,

        MAX_REDIS_LATITUDE

    );


    // RECENTER QUERY ON GEOGRAPHIC BOUNDS

    const queryLatitude =

        (minLatitude + maxLatitude) / 2;


    const longitudeMidpoint =

        (

            minLongitudeOffset +

            maxLongitudeOffset

        ) / 2;


    const queryLongitude =
        normalizeLongitude(

            centerLongitude + longitudeMidpoint

        );


    // ANGULAR SPANS

    const latitudeSpan =

        maxLatitude - minLatitude;


    const longitudeSpan =

        maxLongitudeOffset -
        minLongitudeOffset;


    // CONVERT TO KILOMETRES
    //
    // Using the equatorial longitude distance
    // deliberately overestimates the width
    // at higher latitudes.

    const rawWidthKm =
        degreesToKilometres(longitudeSpan);

    const rawHeightKm =
        degreesToKilometres(latitudeSpan);


    // PAD AND CLAMP QUERY DIMENSIONS

    const widthKm = clamp(

        Math.ceil(
            rawWidthKm * PADDING_FACTOR
        ),

        MIN_QUERY_SIZE_KM,

        MAX_QUERY_WIDTH_KM

    );

    const heightKm = clamp(

        Math.ceil(
            rawHeightKm * PADDING_FACTOR
        ),

        MIN_QUERY_SIZE_KM,

        MAX_QUERY_HEIGHT_KM

    );


    return {

        longitude: queryLongitude,

        latitude: queryLatitude,

        widthKm,

        heightKm,

    };

}