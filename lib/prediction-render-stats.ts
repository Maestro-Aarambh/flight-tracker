import type {
    SimulationTier,
} from "./prediction-scheduler";

import type {
    PredictionRefreshReason,
} from "./aircraft-prediction";


// PREDICTION REFRESH COUNTERS

export interface PredictionRefreshCounters {

    uninitialized: number;

    telemetryChanged: number;

    policyChanged: number;

    invalidWindow: number;

    clockReversed: number;

    expired: number;

}


// PREDICTION RENDER STATISTICS

export interface PredictionRenderStats {

    adaptivePredictionEnabled: boolean;

    simulationTier: SimulationTier | null;

    simulationFrequencyHz: number;

    simulationIntervalMs: number;

    processedAircraftCount: number;

    predictionCacheSize: number;

    predictionRefreshCount: number;

    predictionReuseCount: number;

    exactPredictionCount: number;

    interpolationCount: number;

    refreshReasons: PredictionRefreshCounters;

}


// CREATE REFRESH COUNTERS

export function createPredictionRefreshCounters():
    PredictionRefreshCounters {

    return {

        uninitialized: 0,

        telemetryChanged: 0,

        policyChanged: 0,

        invalidWindow: 0,

        clockReversed: 0,

        expired: 0,

    };

}


// RESET REFRESH COUNTERS

export function resetPredictionRefreshCounters(
    counters: PredictionRefreshCounters
): void {

    counters.uninitialized = 0;

    counters.telemetryChanged = 0;

    counters.policyChanged = 0;

    counters.invalidWindow = 0;

    counters.clockReversed = 0;

    counters.expired = 0;

}


// RECORD REFRESH REASON

export function recordPredictionRefreshReason(

    counters: PredictionRefreshCounters,

    reason: PredictionRefreshReason

): void {

    if (reason !== "none") {

        counters[reason]++;

    }

}


// SHARED RENDER STATISTICS

export const predictionRenderStats:
    PredictionRenderStats = {

        adaptivePredictionEnabled: false,

        simulationTier: null,

        simulationFrequencyHz: 0,

        simulationIntervalMs: 0,

        processedAircraftCount: 0,

        predictionCacheSize: 0,

        predictionRefreshCount: 0,

        predictionReuseCount: 0,

        exactPredictionCount: 0,

        interpolationCount: 0,

        refreshReasons:
            createPredictionRefreshCounters(),

    };