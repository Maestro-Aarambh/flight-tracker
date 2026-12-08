import { Flight } from "./flight";

const EARTH_RADIUS_METERS = 6_371_000;

const MAX_PREDICTION_SECONDS = 60;

export interface PredictedPosition {
    latitude: number;
    longitude: number;
    altitude: number;
}

export function predictAircraftPosition(
    flight: Flight,
    currentTimeSeconds: number
): PredictedPosition {

    const altitude =
        flight.geoAltitudeMeters ??
        flight.baroAltitudeMeters ??
        0;

    const originalPosition = {
        latitude: flight.latitude,
        longitude: flight.longitude,
        altitude,
    };

    // Do not predict movement without sufficient data
    if (
        flight.onGround ||
        flight.velocityMps === null ||
        flight.trueTrackDegrees === null ||
        flight.timePosition === null
    ) {
        return originalPosition;
    }

    // Calculate elapsed time since the reported position
    const elapsedSeconds = Math.min(
        Math.max(
            currentTimeSeconds - flight.timePosition,
            0
        ),
        MAX_PREDICTION_SECONDS
    );

    // Calculate distance travelled
    const distance =
        flight.velocityMps * elapsedSeconds;

    // Convert geographic coordinates to radians
    const latitude =
        flight.latitude * Math.PI / 180;

    const longitude =
        flight.longitude * Math.PI / 180;

    const bearing =
        flight.trueTrackDegrees * Math.PI / 180;

    const angularDistance =
        distance / EARTH_RADIUS_METERS;

    // Calculate predicted latitude
    const predictedLatitude = Math.asin(
        Math.sin(latitude) *
        Math.cos(angularDistance) +

        Math.cos(latitude) *
        Math.sin(angularDistance) *
        Math.cos(bearing)
    );

    // Calculate predicted longitude
    const predictedLongitude =
        longitude + Math.atan2(
            Math.sin(bearing) *
            Math.sin(angularDistance) *
            Math.cos(latitude),

            Math.cos(angularDistance) -
            Math.sin(latitude) *
            Math.sin(predictedLatitude)
        );

    // Estimate altitude using vertical velocity
    const predictedAltitude =
        altitude +
        (flight.verticalRateMps ?? 0) *
        elapsedSeconds;

    return {
        latitude: predictedLatitude * 180 / Math.PI,

        longitude:
            ((predictedLongitude * 180 / Math.PI + 540)
            % 360) - 180,

        altitude: predictedAltitude,
    };
}