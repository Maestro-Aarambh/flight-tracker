import type {
    ReconciledAircraft,
} from "./flight-reconciliation";

import {
    writeReconciledPosition,
} from "./flight-reconciliation";

import type {
    PredictedPosition,
} from "./dead-reckoning";

import type {
    AircraftPredictionState,
    CachedCartesianPosition,
} from "./aircraft-prediction-cache";

import {
    hasSimulationPolicyChanged,
    type SimulationPolicy,
} from "./prediction-scheduler";

import {
    copyCartesianPosition,
    writeCachedAircraftPosition,
} from "./cartesian-interpolation";

import {
    getAircraftSchedulingPhase,
    calculateNextPredictionDeadline,
} from "./prediction-stagger";

import {
    writeCartesianPosition,
} from "./geo";

import {
    RENDER_CONFIG,
} from "./render-config";


// CONFIGURATION

const CONFIG = RENDER_CONFIG.aircraft;


// PREDICTION REFRESH REASONS

export type PredictionRefreshReason =
    | "uninitialized"
    | "telemetryChanged"
    | "policyChanged"
    | "invalidWindow"
    | "clockReversed"
    | "expired"
    | "none";


// REUSABLE PREDICTION CONTEXT

export interface AircraftPredictionContext {

    readonly geographicPosition:
        PredictedPosition;

    readonly startPosition:
        CachedCartesianPosition;

    readonly endPosition:
        CachedCartesianPosition;

}


// CREATE REUSABLE PREDICTION CONTEXT

export function createAircraftPredictionContext():
    AircraftPredictionContext {

    return {

        geographicPosition: {
            latitude: 0,
            longitude: 0,
            altitude: 0,
        },

        startPosition: {
            x: 0,
            y: 0,
            z: 0,
        },

        endPosition: {
            x: 0,
            y: 0,
            z: 0,
        },

    };

}


// VALIDATE CARTESIAN POSITION

function isFiniteCartesianPosition(
    position: CachedCartesianPosition
): boolean {

    return (
        Number.isFinite(position.x) &&
        Number.isFinite(position.y) &&
        Number.isFinite(position.z)
    );

}


// CALCULATE EXACT CARTESIAN PREDICTION

export function writeAircraftCartesianPrediction<
    T extends CachedCartesianPosition
>(
    context: AircraftPredictionContext,
    aircraft: ReconciledAircraft,
    timeSeconds: number,
    target: T
): T {

    if (!Number.isFinite(timeSeconds)) {

        throw new RangeError(
            "Invalid prediction timestamp"
        );

    }


    // EXISTING DEAD RECKONING
    // AND TELEMETRY RECONCILIATION

    writeReconciledPosition(
        aircraft,
        timeSeconds,
        context.geographicPosition
    );


    // PRESERVE EXISTING DISPLAY ALTITUDE

    const altitude = Math.max(
        context.geographicPosition.altitude,
        CONFIG.minDisplayAltitudeMeters
    );


    // CONVERT GEOGRAPHIC POSITION
    // TO CARTESIAN COORDINATES

    return writeCartesianPosition(
        context.geographicPosition.latitude,
        context.geographicPosition.longitude,
        altitude,
        target
    );

}


// DETERMINE WHETHER PREDICTION
// REQUIRES REFRESHING

export function getPredictionRefreshReason(
    state: AircraftPredictionState,
    aircraft: ReconciledAircraft,
    policy: SimulationPolicy,
    currentTimeSeconds: number
): PredictionRefreshReason {


    // VALIDATE CURRENT TIMESTAMP

    if (!Number.isFinite(currentTimeSeconds)) {

        throw new RangeError(
            "Invalid prediction timestamp"
        );

    }


    // NEW OR INVALIDATED AIRCRAFT

    if (!state.initialized) {

        return "uninitialized";

    }


    // NEW RECONCILED TELEMETRY

    if (state.sourceAircraft !== aircraft) {

        return "telemetryChanged";

    }


    // SIMULATION POLICY CHANGE

    if (
        hasSimulationPolicyChanged(
            state.policy,
            policy
        )
    ) {

        return "policyChanged";

    }


    // INVALID CACHE TIMESTAMPS

    if (
        !Number.isFinite(
            state.startTimeSeconds
        ) ||

        !Number.isFinite(
            state.endTimeSeconds
        ) ||

        !Number.isFinite(
            state.nextRefreshTimeSeconds
        ) ||

        state.endTimeSeconds <=
            state.startTimeSeconds ||

        state.nextRefreshTimeSeconds <
            state.startTimeSeconds ||

        state.nextRefreshTimeSeconds >
            state.endTimeSeconds
    ) {

        return "invalidWindow";

    }


    // SYSTEM CLOCK MOVED BACKWARDS

    if (
        currentTimeSeconds <
        state.startTimeSeconds
    ) {

        return "clockReversed";

    }


    // PREDICTION WINDOW EXPIRED

    if (
        currentTimeSeconds >=
            state.nextRefreshTimeSeconds ||

        currentTimeSeconds >=
            state.endTimeSeconds
    ) {

        return "expired";

    }


    // EXISTING PREDICTION REMAINS VALID

    return "none";

}


// GENERATE PREDICTION ENDPOINTS

export function refreshAircraftPrediction(
    context: AircraftPredictionContext,
    state: AircraftPredictionState,
    aircraft: ReconciledAircraft,
    policy: SimulationPolicy,
    currentTimeSeconds: number
): void {


    // VALIDATE AIRCRAFT IDENTITY

    if (state.icao24 !== aircraft.flight.icao24) {

        throw new Error(
            "Aircraft prediction identity mismatch"
        );

    }


    // VALIDATE TIMESTAMP

    if (!Number.isFinite(currentTimeSeconds)) {

        throw new RangeError(
            "Invalid prediction timestamp"
        );

    }


    // VALIDATE SIMULATION INTERVAL

    const intervalSeconds =
        policy.intervalSeconds;

    if (
        !Number.isFinite(intervalSeconds) ||
        intervalSeconds <= 0
    ) {

        throw new RangeError(
            "Invalid simulation interval"
        );

    }


    // PREDICTION WINDOW START

    const startTimeSeconds =
        currentTimeSeconds;


    // DETERMINISTIC AIRCRAFT-SPECIFIC PHASE
    //
    // The same ICAO24 address always receives
    // the same normalized scheduling phase.

    const schedulingPhase =
        getAircraftSchedulingPhase(
            state.icao24
        );


    // STAGGERED PREDICTION DEADLINE
    //
    // Align the next prediction endpoint
    // with the aircraft-specific schedule.
    //
    // This prevents all aircraft from
    // refreshing simultaneously in steady state.

    const endTimeSeconds =
        calculateNextPredictionDeadline(
            startTimeSeconds,
            intervalSeconds,
            schedulingPhase
        );


    // VALIDATE GENERATED PREDICTION WINDOW

    if (
        !Number.isFinite(endTimeSeconds) ||
        endTimeSeconds <= startTimeSeconds
    ) {

        throw new RangeError(
            "Invalid prediction window"
        );

    }


    // GENERATE EXACT START ENDPOINT

    writeAircraftCartesianPrediction(
        context,
        aircraft,
        startTimeSeconds,
        context.startPosition
    );


    // GENERATE EXACT FUTURE ENDPOINT

    writeAircraftCartesianPrediction(
        context,
        aircraft,
        endTimeSeconds,
        context.endPosition
    );


    // VALIDATE BOTH ENDPOINTS BEFORE
    // MODIFYING PERSISTENT CACHE STATE

    if (
        !isFiniteCartesianPosition(
            context.startPosition
        ) ||

        !isFiniteCartesianPosition(
            context.endPosition
        )
    ) {

        throw new Error(
            "Invalid aircraft prediction coordinates"
        );

    }


    // COPY ENDPOINTS INTO PERSISTENT STATE

    copyCartesianPosition(
        context.startPosition,
        state.startPosition
    );

    copyCartesianPosition(
        context.endPosition,
        state.endPosition
    );


    // PUBLISH PREDICTION WINDOW

    state.startTimeSeconds =
        startTimeSeconds;

    state.endTimeSeconds =
        endTimeSeconds;


    // REFRESH DEADLINE MUST MATCH
    // THE END OF THE INTERPOLATION WINDOW

    state.nextRefreshTimeSeconds =
        endTimeSeconds;


    // STORE SOURCE TELEMETRY

    state.sourceAircraft =
        aircraft;


    // STORE ACTIVE SIMULATION POLICY

    state.policy =
        policy;


    // MARK CACHE READY

    state.initialized = true;

}


// UPDATE AND READ AIRCRAFT POSITION

export function writeAdaptiveAircraftPosition<
    T extends CachedCartesianPosition
>(
    context: AircraftPredictionContext,
    state: AircraftPredictionState,
    aircraft: ReconciledAircraft,
    policy: SimulationPolicy,
    currentTimeSeconds: number,
    target: T
): PredictionRefreshReason {


    // DETERMINE WHETHER REFRESH IS REQUIRED

    const refreshReason =
        getPredictionRefreshReason(
            state,
            aircraft,
            policy,
            currentTimeSeconds
        );


    // REFRESH ENDPOINTS WHEN NECESSARY

    if (refreshReason !== "none") {

        refreshAircraftPrediction(
            context,
            state,
            aircraft,
            policy,
            currentTimeSeconds
        );

    }


    // INTERPOLATE CURRENT POSITION
    // DIRECTLY INTO THE REUSABLE TARGET

    const written =
        writeCachedAircraftPosition(
            state,
            currentTimeSeconds,
            target
        );


    // PROTECT AGAINST INVALID CACHE STATE

    if (!written) {

        throw new Error(
            "Unable to read cached aircraft prediction"
        );

    }


    // RETURN REFRESH REASON FOR
    // FUTURE PERFORMANCE INSTRUMENTATION

    return refreshReason;

}