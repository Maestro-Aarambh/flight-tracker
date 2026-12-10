import type { Flight } from "./flight";

import {
    predictAircraftPosition,
    writePredictedAircraftPosition,
    type PredictedPosition,
} from "./dead-reckoning";

import { RENDER_CONFIG } from "./render-config";


// CONFIGURATION

const CONFIG = RENDER_CONFIG.reconciliation;


// INTERFACES

export interface PositionOffset {
    latitude: number;
    longitude: number;
    altitude: number;
}

export interface ReconciledAircraft {
    flight: Flight;
    correctionOffset: PositionOffset;
    correctionStartedAt: number;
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

function smoothstep(value: number): number {
    return value * value * (3 - 2 * value);
}

function normalizeLongitude(longitude: number): number {
    return ((longitude + 180) % 360 + 360)
        % 360 - 180;
}

function getObservationTime(flight: Flight): number {
   return flight.timePosition ?? flight.lastContact ?? -Infinity;
}


// CREATE RECONCILED AIRCRAFT

export function createReconciledAircraft(
    flight: Flight,
    currentTimeSeconds: number
): ReconciledAircraft {

    return {
        flight,

        correctionOffset: {
            latitude: 0,
            longitude: 0,
            altitude: 0,
        },

        correctionStartedAt: currentTimeSeconds,
    };
}


// ALLOCATION-FREE RECONCILIATION

export function writeReconciledPosition(
    aircraft: ReconciledAircraft,
    currentTimeSeconds: number,
    target: PredictedPosition
): PredictedPosition {

    // WRITE PREDICTED POSITION INTO TARGET

    writePredictedAircraftPosition(
        aircraft.flight,
        currentTimeSeconds,
        target
    );


    // CALCULATE CORRECTION PROGRESS

    const progress = clamp(
        (
            currentTimeSeconds -
            aircraft.correctionStartedAt
        ) / CONFIG.correctionDurationSeconds,
        0,
        1
    );


    // CORRECTION HAS COMPLETED

    if (progress >= 1) {

        // Preserve the original reconciliation
        // coordinate normalization behaviour.

        target.latitude = clamp(
            target.latitude,
            -90,
            90
        );

        target.longitude = normalizeLongitude(
            target.longitude
        );

        return target;
    }


    // CALCULATE SMOOTH CORRECTION WEIGHT

    const correctionWeight =
        1 - smoothstep(progress);


    // APPLY CORRECTION IN PLACE

    target.latitude = clamp(
        target.latitude +
        aircraft.correctionOffset.latitude *
        correctionWeight,
        -90,
        90
    );

    target.longitude = normalizeLongitude(
        target.longitude +
        aircraft.correctionOffset.longitude *
        correctionWeight
    );

    target.altitude =
        target.altitude +
        aircraft.correctionOffset.altitude *
        correctionWeight;


    return target;
}


// BACKWARD-COMPATIBLE INTERFACE

export function getReconciledPosition(
    aircraft: ReconciledAircraft,
    currentTimeSeconds: number
): PredictedPosition {

    return writeReconciledPosition(
        aircraft,
        currentTimeSeconds,
        {
            latitude: 0,
            longitude: 0,
            altitude: 0,
        }
    );
}


// RECONCILE INCOMING AIRCRAFT TELEMETRY

export function reconcileAircraft(
    existing: ReconciledAircraft,
    incoming: Flight,
    currentTimeSeconds: number
): ReconciledAircraft {

    // IGNORE DUPLICATE OR OLDER OBSERVATIONS

    if (
        getObservationTime(incoming) <=
        getObservationTime(existing.flight)
    ) {
        return existing;
    }


    // CURRENTLY DISPLAYED POSITION

    const displayedPosition =
        getReconciledPosition(
            existing,
            currentTimeSeconds
        );


    // PREDICTION FROM NEW TELEMETRY

    const incomingPrediction =
        predictAircraftPosition(
            incoming,
            currentTimeSeconds
        );


    // CALCULATE CORRECTION OFFSET

    return {
        flight: incoming,

        correctionOffset: {

            latitude:
                displayedPosition.latitude -
                incomingPrediction.latitude,

            longitude:
                normalizeLongitude(
                    displayedPosition.longitude -
                    incomingPrediction.longitude
                ),

            altitude:
                displayedPosition.altitude -
                incomingPrediction.altitude,

        },

        correctionStartedAt:
            currentTimeSeconds,
    };
}


// RECONCILE COMPLETE FLIGHT SNAPSHOT

export function reconcileFlightSnapshot(
    existingAircraft: ReadonlyMap<
        string,
        ReconciledAircraft
    >,
    incomingFlights: readonly Flight[],
    currentTimeSeconds: number
): Map<string, ReconciledAircraft> {

    const nextAircraft =
        new Map<string, ReconciledAircraft>();


    for (const flight of incomingFlights) {

        const existing =
            nextAircraft.get(flight.icao24) ??
            existingAircraft.get(flight.icao24);


        const reconciled = existing

            ? reconcileAircraft(
                existing,
                flight,
                currentTimeSeconds
            )

            : createReconciledAircraft(
                flight,
                currentTimeSeconds
            );


        nextAircraft.set(
            flight.icao24,
            reconciled
        );

    }

    return nextAircraft;
}