import {
    createPredictionRefreshCounters,
    resetPredictionRefreshCounters,
    type PredictionRenderStats,
    type PredictionRefreshCounters,
} from "./prediction-render-stats";


// REFRESH REASONS

const REFRESH_REASON_KEYS = [

    "uninitialized",

    "telemetryChanged",

    "policyChanged",

    "invalidWindow",

    "clockReversed",

    "expired",

] as const;


// REPORT INTERFACE

export interface PredictionStatsSummary {

    frames: number;

    totalProcessedAircraft: number;

    totalRefreshes: number;

    totalReuses: number;

    totalExactPredictions: number;

    totalInterpolations: number;

    exactPredictionsAvoided: number;

    averageRefreshesPerFrame: number;

    averageExactPredictionsPerFrame: number;

    averageProcessedAircraftPerFrame: number;

    peakRefreshesPerFrame: number;

    peakExactPredictionsPerFrame: number;

    cacheHitPercentage: number;

    exactPredictionReductionPercentage: number;

    exactPredictionsPerSecond: number;

    baselinePredictionsPerSecond: number;

    invalidFrames: number;

    countersValid: boolean;

    refreshReasons: PredictionRefreshCounters;

}


// VALIDATE FRAME COUNTERS

export function validatePredictionFrame(
    stats: PredictionRenderStats
): boolean {

    const {

        adaptivePredictionEnabled,

        processedAircraftCount,

        predictionCacheSize,

        predictionRefreshCount,

        predictionReuseCount,

        exactPredictionCount,

        interpolationCount,

        refreshReasons,

    } = stats;


    // VALIDATE NONNEGATIVE INTEGER COUNTERS

    if (

        !Number.isSafeInteger(processedAircraftCount) ||
        processedAircraftCount < 0 ||

        !Number.isSafeInteger(predictionCacheSize) ||
        predictionCacheSize < 0 ||

        !Number.isSafeInteger(predictionRefreshCount) ||
        predictionRefreshCount < 0 ||

        !Number.isSafeInteger(predictionReuseCount) ||
        predictionReuseCount < 0 ||

        !Number.isSafeInteger(exactPredictionCount) ||
        exactPredictionCount < 0 ||

        !Number.isSafeInteger(interpolationCount) ||
        interpolationCount < 0

    ) {

        return false;

    }


    // VALIDATE REFRESH REASON ACCOUNTING

    let totalReasons = 0;

    for (const reason of REFRESH_REASON_KEYS) {

        const count = refreshReasons[reason];

        if (
            !Number.isSafeInteger(count) ||
            count < 0
        ) {

            return false;

        }

        totalReasons += count;

    }


    if (totalReasons !== predictionRefreshCount) {

        return false;

    }


    // ORIGINAL PREDICTION PIPELINE

    if (!adaptivePredictionEnabled) {

        return (

            predictionRefreshCount === 0 &&

            predictionReuseCount === 0 &&

            interpolationCount === 0 &&

            predictionCacheSize === 0 &&

            exactPredictionCount ===
                processedAircraftCount

        );

    }


    // ADAPTIVE PREDICTION PIPELINE

    return (

        predictionRefreshCount +
            predictionReuseCount ===
            processedAircraftCount &&

        exactPredictionCount ===
            predictionRefreshCount * 2 &&

        interpolationCount ===
            processedAircraftCount &&

        predictionCacheSize ===
            processedAircraftCount

    );

}


// =============================================
// PREDICTION STATISTICS ACCUMULATOR
// =============================================

export class PredictionStatsAccumulator {

    private frames = 0;

    private totalProcessedAircraft = 0;

    private totalRefreshes = 0;

    private totalReuses = 0;

    private totalExactPredictions = 0;

    private totalInterpolations = 0;

    private peakRefreshesPerFrame = 0;

    private peakExactPredictionsPerFrame = 0;

    private invalidFrames = 0;


    private readonly refreshReasons =
        createPredictionRefreshCounters();


    // RECORD CURRENT FRAME

    record(stats: PredictionRenderStats): void {

        this.frames++;


        // VALIDATE COUNTERS

        if (!validatePredictionFrame(stats)) {

            this.invalidFrames++;

            return;

        }


        // ACCUMULATE FRAME TOTALS

        this.totalProcessedAircraft +=
            stats.processedAircraftCount;

        this.totalRefreshes +=
            stats.predictionRefreshCount;

        this.totalReuses +=
            stats.predictionReuseCount;

        this.totalExactPredictions +=
            stats.exactPredictionCount;

        this.totalInterpolations +=
            stats.interpolationCount;


        // TRACK PEAK WORKLOAD

        this.peakRefreshesPerFrame = Math.max(

            this.peakRefreshesPerFrame,

            stats.predictionRefreshCount

        );

        this.peakExactPredictionsPerFrame = Math.max(

            this.peakExactPredictionsPerFrame,

            stats.exactPredictionCount

        );


        // ACCUMULATE REFRESH REASONS

        for (const reason of REFRESH_REASON_KEYS) {

            this.refreshReasons[reason] +=
                stats.refreshReasons[reason];

        }

    }


    // GENERATE INTERVAL SUMMARY

    summarize(
        elapsedSeconds: number
    ): PredictionStatsSummary {


        if (
            !Number.isFinite(elapsedSeconds) ||
            elapsedSeconds <= 0
        ) {

            throw new RangeError(
                "Invalid reporting interval"
            );

        }


        const validFrames =
            this.frames - this.invalidFrames;


        const exactPredictionsAvoided =

            this.totalProcessedAircraft -

            this.totalExactPredictions;


        const adaptiveAircraftCount =

            this.totalRefreshes +

            this.totalReuses;


        // CACHE HIT PERCENTAGE

        const cacheHitPercentage =

            adaptiveAircraftCount > 0

                ? this.totalReuses /
                    adaptiveAircraftCount *
                    100

                : 0;


        // EXACT PREDICTION REDUCTION

        const exactPredictionReductionPercentage =

            this.totalProcessedAircraft > 0

                ? exactPredictionsAvoided /
                    this.totalProcessedAircraft *
                    100

                : 0;


        return {

            frames:
                this.frames,

            totalProcessedAircraft:
                this.totalProcessedAircraft,

            totalRefreshes:
                this.totalRefreshes,

            totalReuses:
                this.totalReuses,

            totalExactPredictions:
                this.totalExactPredictions,

            totalInterpolations:
                this.totalInterpolations,

            exactPredictionsAvoided,


            averageRefreshesPerFrame:

                validFrames > 0

                    ? this.totalRefreshes /
                        validFrames

                    : 0,


            averageExactPredictionsPerFrame:

                validFrames > 0

                    ? this.totalExactPredictions /
                        validFrames

                    : 0,


            averageProcessedAircraftPerFrame:

                validFrames > 0

                    ? this.totalProcessedAircraft /
                        validFrames

                    : 0,


            peakRefreshesPerFrame:
                this.peakRefreshesPerFrame,

            peakExactPredictionsPerFrame:
                this.peakExactPredictionsPerFrame,

            cacheHitPercentage,

            exactPredictionReductionPercentage,


            exactPredictionsPerSecond:

                this.totalExactPredictions /
                elapsedSeconds,


            baselinePredictionsPerSecond:

                this.totalProcessedAircraft /
                elapsedSeconds,


            invalidFrames:
                this.invalidFrames,

            countersValid:
                this.invalidFrames === 0,


            // RETURN INDEPENDENT REPORT OBJECT

            refreshReasons: {

                ...this.refreshReasons,

            },

        };

    }


    // RESET REPORTING INTERVAL

    reset(): void {

        this.frames = 0;

        this.totalProcessedAircraft = 0;

        this.totalRefreshes = 0;

        this.totalReuses = 0;

        this.totalExactPredictions = 0;

        this.totalInterpolations = 0;

        this.peakRefreshesPerFrame = 0;

        this.peakExactPredictionsPerFrame = 0;

        this.invalidFrames = 0;


        resetPredictionRefreshCounters(
            this.refreshReasons
        );

    }


    // GENERATE SUMMARY AND RESET

    summarizeAndReset(
        elapsedSeconds: number
    ): PredictionStatsSummary {

        const summary =
            this.summarize(elapsedSeconds);

        this.reset();

        return summary;

    }

}