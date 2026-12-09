import type { Flight } from "./flight";

import {
    predictAircraftPosition,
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


function normalizeLongitude(
    longitude: number
): number {

    return ((longitude + 180) % 360 + 360) % 360 - 180;
}


// OBSERVATION TIMESTAMP

function getObservationTime(
    flight: Flight
): number {

    return flight.timePosition ?? flight.lastContact;
}


// INITIALIZE AIRCRAFT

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


// CALCULATE DISPLAYED POSITION

export function getReconciledPosition(
    aircraft: ReconciledAircraft,
    currentTimeSeconds: number
): PredictedPosition {

    // Predict position using latest telemetry

    const predicted = predictAircraftPosition(
        aircraft.flight,
        currentTimeSeconds
    );


    // Calculate correction progress

    const elapsedSeconds =
        currentTimeSeconds -
        aircraft.correctionStartedAt;

    const progress = clamp(
        elapsedSeconds /
        CONFIG.correctionDurationSeconds,
        0,
        1
    );


    // Gradually remove the correction offset

    const correctionWeight =
        1 - smoothstep(progress);


    return {

        latitude: clamp(
            predicted.latitude +
            aircraft.correctionOffset.latitude *
            correctionWeight,
            -90,
            90
        ),

        longitude: normalizeLongitude(
            predicted.longitude +
            aircraft.correctionOffset.longitude *
            correctionWeight
        ),

        altitude:
            predicted.altitude +
            aircraft.correctionOffset.altitude *
            correctionWeight,

    };
}


// RECONCILE UPDATED TELEMETRY

export function reconcileAircraft(
    existing: ReconciledAircraft,
    incoming: Flight,
    currentTimeSeconds: number
): ReconciledAircraft {

    const existingObservation =
        getObservationTime(existing.flight);

    const incomingObservation =
        getObservationTime(incoming);


    // Ignore older or duplicate position observations

    if (incomingObservation <= existingObservation) {
        return existing;
    }


    // Find the currently displayed position

    const displayedPosition =
        getReconciledPosition(
            existing,
            currentTimeSeconds
        );


    // Predict position using the incoming telemetry

    const incomingPrediction =
        predictAircraftPosition(
            incoming,
            currentTimeSeconds
        );


    // Calculate correction offset

    const correctionOffset: PositionOffset = {

        latitude:
            displayedPosition.latitude -
            incomingPrediction.latitude,

        longitude: normalizeLongitude(
            displayedPosition.longitude -
            incomingPrediction.longitude
        ),

        altitude:
            displayedPosition.altitude -
            incomingPrediction.altitude,

    };


    // Replace telemetry while preserving visual continuity

    return {

        flight: incoming,

        correctionOffset,

        correctionStartedAt: currentTimeSeconds,

    };
}


// RECONCILE COMPLETE SNAPSHOT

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


        if (existing) {

            nextAircraft.set(
                flight.icao24,
                reconcileAircraft(
                    existing,
                    flight,
                    currentTimeSeconds
                )
            );

        } else {

            nextAircraft.set(
                flight.icao24,
                createReconciledAircraft(
                    flight,
                    currentTimeSeconds
                )
            );
        }
    }

    return nextAircraft;
}