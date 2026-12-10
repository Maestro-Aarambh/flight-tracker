import type { Flight } from "./flight";

import {
    EARTH_REAL_RADIUS_METERS,
    degreesToRadians,
    radiansToDegrees,
} from "./geo";


// CONFIGURATION

export const MAX_PREDICTION_SECONDS = 180;


// INTERFACES

export interface PredictedPosition {
    latitude: number;
    longitude: number;
    altitude: number;
}


// LONGITUDE NORMALIZATION

function normalizeLongitude(longitude: number): number {
    return ((longitude + 180) % 360 + 360) % 360 - 180;
}


// ALLOCATION-FREE DEAD RECKONING

export function writePredictedAircraftPosition(
    flight: Flight,
    currentTimeSeconds: number,
    target: PredictedPosition
): PredictedPosition {

    // SELECT AVAILABLE ALTITUDE

    const altitude =
        flight.geoAltitudeMeters ??
        flight.baroAltitudeMeters ??
        0;


    // INITIALIZE TARGET

    target.latitude = flight.latitude;
    target.longitude = flight.longitude;
    target.altitude = altitude;


    // VALIDATE MOVEMENT DATA

    if (
        flight.onGround ||
        flight.velocityMps === null ||
        flight.trueTrackDegrees === null ||
        flight.timePosition === null
    ) {
        return target;
    }


    // CALCULATE ELAPSED TIME

    const elapsedSeconds = Math.min(
        Math.max(
            currentTimeSeconds - flight.timePosition,
            0
        ),
        MAX_PREDICTION_SECONDS
    );


    // DISTANCE TRAVELLED

    const distance =
        flight.velocityMps * elapsedSeconds;


    // CONVERT TO RADIANS

    const latitude =
        degreesToRadians(flight.latitude);

    const longitude =
        degreesToRadians(flight.longitude);

    const bearing =
        degreesToRadians(flight.trueTrackDegrees);


    // ANGULAR DISTANCE

    const angularDistance =
        distance / EARTH_REAL_RADIUS_METERS;


    // PRECOMPUTE TRIGONOMETRIC VALUES

    const sinLatitude = Math.sin(latitude);
    const cosLatitude = Math.cos(latitude);

    const sinDistance = Math.sin(angularDistance);
    const cosDistance = Math.cos(angularDistance);

    const sinBearing = Math.sin(bearing);
    const cosBearing = Math.cos(bearing);


    // PREDICT LATITUDE

    const latitudeTerm =
        sinLatitude * cosDistance +
        cosLatitude * sinDistance * cosBearing;

    const predictedLatitude = Math.asin(
        Math.max(-1, Math.min(1, latitudeTerm))
    );


    // PREDICT LONGITUDE

    const predictedLongitude =
        longitude +
        Math.atan2(
            sinBearing * sinDistance * cosLatitude,

            cosDistance -
            sinLatitude * Math.sin(predictedLatitude)
        );


    // WRITE INTO REUSABLE TARGET

    target.latitude =
        radiansToDegrees(predictedLatitude);

    target.longitude =
        normalizeLongitude(
            radiansToDegrees(predictedLongitude)
        );

    target.altitude =
        altitude +
        (flight.verticalRateMps ?? 0) *
        elapsedSeconds;

    return target;
}


// BACKWARD-COMPATIBLE FUNCTION

export function predictAircraftPosition(
    flight: Flight,
    currentTimeSeconds: number
): PredictedPosition {

    return writePredictedAircraftPosition(
        flight,
        currentTimeSeconds,
        {
            latitude: 0,
            longitude: 0,
            altitude: 0,
        }
    );
}