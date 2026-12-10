import assert from "node:assert/strict";

import {
    PredictionStatsAccumulator,
    validatePredictionFrame,
} from "../lib/prediction-stats-accumulator";

import {
    createPredictionRefreshCounters,
    type PredictionRenderStats,
} from "../lib/prediction-render-stats";


// MATHEMATICAL STATISTICS FIXTURE

function createAdaptiveFrame(
    population: number,
    refreshes: number
): PredictionRenderStats {

    const refreshReasons =
        createPredictionRefreshCounters();

    refreshReasons.expired =
        refreshes;

    return {

        adaptivePredictionEnabled: true,

        simulationTier: "global",

        simulationFrequencyHz: 5,

        simulationIntervalMs: 200,

        processedAircraftCount:
            population,

        predictionCacheSize:
            population,

        predictionRefreshCount:
            refreshes,

        predictionReuseCount:
            population - refreshes,

        exactPredictionCount:
            refreshes * 2,

        interpolationCount:
            population,

        refreshReasons,

    };

}


// TEST 1 — EMPTY ACCUMULATOR

const accumulator =
    new PredictionStatsAccumulator();

let summary =
    accumulator.summarize(5);

assert.equal(summary.frames, 0);
assert.equal(summary.totalExactPredictions, 0);
assert.equal(summary.cacheHitPercentage, 0);
assert.equal(summary.countersValid, true);

console.log("PASS: Empty accumulator");


// TEST 2 — VALID ADAPTIVE FRAME

const frame =
    createAdaptiveFrame(12_000, 800);

assert.equal(
    validatePredictionFrame(frame),
    true
);

console.log("PASS: Valid adaptive frame");


// TEST 3 — INVALID REFRESH ACCOUNTING

assert.equal(

    validatePredictionFrame({

        ...frame,

        predictionReuseCount: 1,

    }),

    false

);

console.log("PASS: Invalid refresh accounting rejected");


// TEST 4 — INVALID EXACT PREDICTION ACCOUNTING

assert.equal(

    validatePredictionFrame({

        ...frame,

        exactPredictionCount: 800,

    }),

    false

);

console.log("PASS: Invalid exact prediction count rejected");


// TEST 5 — INVALID INTERPOLATION ACCOUNTING

assert.equal(

    validatePredictionFrame({

        ...frame,

        interpolationCount: 0,

    }),

    false

);

console.log("PASS: Invalid interpolation count rejected");


// TEST 6 — INVALID CACHE SIZE

assert.equal(

    validatePredictionFrame({

        ...frame,

        predictionCacheSize: 10,

    }),

    false

);

console.log("PASS: Invalid cache size rejected");


// TEST 7 — INVALID REFRESH REASONS

assert.equal(

    validatePredictionFrame({

        ...frame,

        refreshReasons:
            createPredictionRefreshCounters(),

    }),

    false

);

console.log("PASS: Invalid refresh reasons rejected");


// TEST 8 — INVALID NUMERICAL COUNTERS

for (const count of [
    -1,
    NaN,
    Infinity,
    0.5,
]) {

    assert.equal(

        validatePredictionFrame({

            ...frame,

            exactPredictionCount: count,

        }),

        false

    );

}

console.log("PASS: Invalid numerical counters rejected");


// TEST 9 — SINGLE FRAME ACCUMULATION

accumulator.record(frame);

summary =
    accumulator.summarize(1);

assert.equal(summary.frames, 1);

assert.equal(
    summary.totalProcessedAircraft,
    12_000
);

assert.equal(
    summary.totalRefreshes,
    800
);

assert.equal(
    summary.totalReuses,
    11_200
);

assert.equal(
    summary.totalExactPredictions,
    1600
);

assert.equal(
    summary.totalInterpolations,
    12_000
);

console.log("PASS: Single frame accumulation");


// TEST 10 — CACHE HIT PERCENTAGE

assert.ok(

    Math.abs(

        summary.cacheHitPercentage -

        93.33333333333333

    ) < 1e-9

);

console.log("PASS: Cache hit percentage");


// TEST 11 — EXACT PREDICTION REDUCTION

assert.equal(

    summary.exactPredictionsAvoided,

    10_400

);

assert.ok(

    Math.abs(

        summary.exactPredictionReductionPercentage -

        86.66666666666667

    ) < 1e-9

);

console.log("PASS: Exact prediction reduction");


// TEST 12 — MULTIPLE FRAME ACCUMULATION

accumulator.record(
    createAdaptiveFrame(12_000, 900)
);

accumulator.record(
    createAdaptiveFrame(12_000, 700)
);

summary =
    accumulator.summarize(3);

assert.equal(summary.frames, 3);

assert.equal(
    summary.totalProcessedAircraft,
    36_000
);

assert.equal(
    summary.totalRefreshes,
    2400
);

assert.equal(
    summary.totalExactPredictions,
    4800
);

console.log("PASS: Multiple frame accumulation");


// TEST 13 — PEAK WORKLOAD TRACKING

assert.equal(

    summary.peakRefreshesPerFrame,

    900

);

assert.equal(

    summary.peakExactPredictionsPerFrame,

    1800

);

console.log("PASS: Peak prediction workload");


// TEST 14 — PER-FRAME AVERAGES

assert.equal(

    summary.averageRefreshesPerFrame,

    800

);

assert.equal(

    summary.averageExactPredictionsPerFrame,

    1600

);

assert.equal(

    summary.averageProcessedAircraftPerFrame,

    12_000

);

console.log("PASS: Per-frame averages");


// TEST 15 — PER-SECOND RATES

assert.equal(

    summary.exactPredictionsPerSecond,

    1600

);

assert.equal(

    summary.baselinePredictionsPerSecond,

    12_000

);

console.log("PASS: Prediction rates per second");


// TEST 16 — REFRESH REASON ACCUMULATION

assert.equal(

    summary.refreshReasons.expired,

    2400

);

assert.equal(

    summary.refreshReasons.telemetryChanged,

    0

);

console.log("PASS: Refresh reason accumulation");


// TEST 17 — INDEPENDENT SUMMARY OBJECT

const previousSummary =
    accumulator.summarize(3);

accumulator.reset();

assert.equal(

    previousSummary.refreshReasons.expired,

    2400

);

assert.equal(

    accumulator.summarize(5)
        .refreshReasons.expired,

    0

);

console.log("PASS: Independent report snapshots");


// TEST 18 — INITIAL CACHE POPULATION

const initialFrame =
    createAdaptiveFrame(12_000, 12_000);

initialFrame.refreshReasons.expired = 0;

initialFrame.refreshReasons.uninitialized =
    12_000;

accumulator.record(initialFrame);

summary =
    accumulator.summarize(1);

assert.equal(
    summary.cacheHitPercentage,
    0
);

assert.equal(
    summary.exactPredictionReductionPercentage,
    -100
);

assert.equal(
    summary.exactPredictionsAvoided,
    -12_000
);

console.log("PASS: Initial population overhead preserved");


// TEST 19 — ORIGINAL PIPELINE

accumulator.reset();

const baseline: PredictionRenderStats = {

    adaptivePredictionEnabled: false,

    simulationTier: null,

    simulationFrequencyHz: 0,

    simulationIntervalMs: 0,

    processedAircraftCount: 12_000,

    predictionCacheSize: 0,

    predictionRefreshCount: 0,

    predictionReuseCount: 0,

    exactPredictionCount: 12_000,

    interpolationCount: 0,

    refreshReasons:
        createPredictionRefreshCounters(),

};

assert.equal(

    validatePredictionFrame(baseline),

    true

);

accumulator.record(baseline);

summary =
    accumulator.summarize(1);

assert.equal(

    summary.exactPredictionReductionPercentage,

    0

);

assert.equal(

    summary.totalExactPredictions,

    12_000

);

console.log("PASS: Original prediction pipeline accounting");


// TEST 20 — EMPTY AIRCRAFT POPULATION

accumulator.reset();

const emptyFrame =
    createAdaptiveFrame(0, 0);

assert.equal(

    validatePredictionFrame(emptyFrame),

    true

);

accumulator.record(emptyFrame);

summary =
    accumulator.summarize(1);

assert.equal(summary.totalProcessedAircraft, 0);

assert.equal(summary.cacheHitPercentage, 0);

assert.equal(
    summary.exactPredictionReductionPercentage,
    0
);

console.log("PASS: Empty aircraft population");


// TEST 21 — INVALID FRAME TRACKING

accumulator.reset();

accumulator.record(frame);

accumulator.record({

    ...frame,

    predictionRefreshCount: -1,

});

summary =
    accumulator.summarize(1);

assert.equal(summary.frames, 2);

assert.equal(summary.invalidFrames, 1);

assert.equal(summary.countersValid, false);

assert.equal(
    summary.totalProcessedAircraft,
    12_000
);

assert.equal(
    summary.averageRefreshesPerFrame,
    800
);

console.log("PASS: Invalid frame tracking");


// TEST 22 — INVALID REPORTING INTERVAL

for (const interval of [
    0,
    -1,
    NaN,
    Infinity,
]) {

    assert.throws(

        () => accumulator.summarize(interval),

        RangeError

    );

}

console.log("PASS: Invalid reporting intervals rejected");


// TEST 23 — SUMMARY AND RESET

const completedSummary =
    accumulator.summarizeAndReset(5);

assert.equal(completedSummary.frames, 2);

summary =
    accumulator.summarize(5);

assert.equal(summary.frames, 0);

assert.equal(summary.invalidFrames, 0);

assert.equal(summary.totalRefreshes, 0);

assert.equal(summary.peakRefreshesPerFrame, 0);

console.log("PASS: Summary and reset");


// TEST 24 — GLOBAL BENCHMARK FIXTURE

const population = 12_032;

const simulationFPS = 75;

const durationSeconds = 5;

const frames =
    simulationFPS * durationSeconds;

const refreshesPerFrame = 802;

const globalFrame =
    createAdaptiveFrame(
        population,
        refreshesPerFrame
    );

for (let i = 0; i < frames; i++) {

    accumulator.record(globalFrame);

}

summary =
    accumulator.summarizeAndReset(
        durationSeconds
    );

assert.equal(

    summary.frames,

    375

);

assert.equal(

    summary.totalProcessedAircraft,

    population * frames

);

assert.equal(

    summary.totalRefreshes,

    refreshesPerFrame * frames

);

assert.equal(

    summary.totalExactPredictions,

    refreshesPerFrame * frames * 2

);

assert.ok(

    summary.exactPredictionReductionPercentage > 86

);

assert.ok(

    summary.cacheHitPercentage > 93

);

assert.equal(summary.countersValid, true);

console.log("PASS: Global benchmark accounting");


// TEST 25 — REUSED SOURCE OBJECT

const reusedFrame =
    createAdaptiveFrame(100, 10);

accumulator.record(reusedFrame);


// MUTATE SHARED FRAME STATISTICS

reusedFrame.predictionRefreshCount = 20;

reusedFrame.predictionReuseCount = 80;

reusedFrame.exactPredictionCount = 40;

reusedFrame.refreshReasons.expired = 20;

accumulator.record(reusedFrame);

const reuseSummary =
    accumulator.summarizeAndReset(1);

assert.equal(reuseSummary.totalRefreshes, 30);

assert.equal(reuseSummary.totalReuses, 170);

assert.equal(
    reuseSummary.totalExactPredictions,
    60
);

assert.equal(
    reuseSummary.refreshReasons.expired,
    30
);

console.log("PASS: Reused frame object accounting");


// REPORT

console.table({

    frames:
        summary.frames,

    processedAircraft:
        summary.totalProcessedAircraft,

    refreshes:
        summary.totalRefreshes,

    cacheReuses:
        summary.totalReuses,

    exactPredictions:
        summary.totalExactPredictions,

    exactPredictionsAvoided:
        summary.exactPredictionsAvoided,

    averageRefreshesPerFrame:
        summary.averageRefreshesPerFrame,

    cacheHitPercentage:

        `${summary.cacheHitPercentage.toFixed(2)}%`,

    predictionReduction:

        `${summary.exactPredictionReductionPercentage.toFixed(2)}%`,

    exactPredictionsPerSecond:
        summary.exactPredictionsPerSecond,

    baselinePredictionsPerSecond:
        summary.baselinePredictionsPerSecond,

    countersValid:
        summary.countersValid,

});

console.log(

    "\nAll 25 prediction statistics accumulator tests passed."

);