import assert from "node:assert/strict";

import {

    CPUProfiler,

    CPU_PROFILE_STAGES,

    createCPUFrameProfile,

} from "../lib/cpu-profiler";

import {

    CPUProfileAccumulator,

} from "../lib/cpu-profile-accumulator";


// TEST FIXTURE

let now = 0;

const normalProfiler = new CPUProfiler(

    {
        enabled: true,
        sampleEveryNFrames: 1_000_000,
    },

    () => now

);

const detailedProfiler = new CPUProfiler(

    {
        enabled: true,
        sampleEveryNFrames: 1,
    },

    () => now

);

const accumulator =
    new CPUProfileAccumulator();


function recordNormalFrame(
    durationMs: number
): void {

    normalProfiler.beginFrame();

    now += durationMs;

    const profile =
        normalProfiler.endFrame();

    assert.ok(profile);

    accumulator.record(profile);

}


function recordDetailedFrame(

    predictionMs: number,

    orientationMs: number,

    unattributedMs = 0

): void {

    detailedProfiler.beginFrame();


    detailedProfiler.beginStage(
        "prediction"
    );

    now += predictionMs;

    detailedProfiler.endStage();


    detailedProfiler.beginStage(
        "orientation"
    );

    now += orientationMs;

    detailedProfiler.endStage();


    now += unattributedMs;


    const profile =
        detailedProfiler.endFrame();

    assert.ok(profile);

    accumulator.record(profile);

}


// TEST 1 — EMPTY ACCUMULATOR

const empty =
    accumulator.summarize();

assert.equal(empty.totalFrames, 0);

assert.equal(
    empty.normalFrames.averageTimeMs,
    0
);

assert.equal(
    empty.detailedFrames.p95TimeMs,
    0
);

for (const stage of CPU_PROFILE_STAGES) {

    assert.equal(
        empty.stages[stage].totalCalls,
        0
    );

}

console.log(
    "PASS: Empty accumulator"
);


// TEST 2 — NORMAL FRAME STATISTICS

for (const duration of [2, 4, 6, 8, 10]) {

    recordNormalFrame(duration);

}

const normal =
    accumulator.summarize();

assert.equal(normal.totalFrames, 5);

assert.equal(
    normal.normalFrames.samples,
    5
);

assert.equal(
    normal.normalFrames.totalTimeMs,
    30
);

assert.equal(
    normal.normalFrames.averageTimeMs,
    6
);

assert.equal(
    normal.normalFrames.minTimeMs,
    2
);

assert.equal(
    normal.normalFrames.maxTimeMs,
    10
);

console.log(
    "PASS: Normal frame statistics"
);


// TEST 3 — P95 CALCULATION

accumulator.reset();

for (let i = 100; i >= 1; i--) {

    recordNormalFrame(i);

}

const percentile =
    accumulator.summarize();

assert.equal(
    percentile.normalFrames.p95TimeMs,
    95
);

assert.equal(
    percentile.normalFrames.averageTimeMs,
    50.5
);

console.log(
    "PASS: P95 calculation"
);


// TEST 4 — SEPARATE SAMPLE GROUPS

accumulator.reset();

recordNormalFrame(4);

recordNormalFrame(6);

recordDetailedFrame(3, 5, 2);

const separated =
    accumulator.summarize();

assert.equal(
    separated.totalFrames,
    3
);

assert.equal(
    separated.normalFrames.samples,
    2
);

assert.equal(
    separated.normalFrames.averageTimeMs,
    5
);

assert.equal(
    separated.detailedFrames.samples,
    1
);

assert.equal(
    separated.detailedFrames.averageTimeMs,
    10
);

console.log(
    "PASS: Normal and detailed frames separated"
);


// TEST 5 — STAGE ACCUMULATION

accumulator.reset();

recordDetailedFrame(2, 4, 1);

recordDetailedFrame(6, 8, 3);

const accumulated =
    accumulator.summarize();

assert.equal(
    accumulated.stages.prediction.totalTimeMs,
    8
);

assert.equal(
    accumulated.stages.prediction.totalCalls,
    2
);

assert.equal(
    accumulated.stages.orientation.totalTimeMs,
    12
);

console.log(
    "PASS: Stage accumulation"
);


// TEST 6 — AVERAGE STAGE TIME

assert.equal(

    accumulated.stages.prediction
        .averageTimePerFrameMs,

    4

);

assert.equal(

    accumulated.stages.orientation
        .averageTimePerFrameMs,

    6

);

console.log(
    "PASS: Average stage time"
);


// TEST 7 — CALL STATISTICS

assert.equal(

    accumulated.stages.prediction
        .averageCallsPerFrame,

    1

);

assert.equal(

    accumulated.stages.prediction
        .averageTimePerCallMs,

    4

);

console.log(
    "PASS: Stage call statistics"
);


// TEST 8 — STAGE DISTRIBUTION

assert.equal(

    accumulated.stages.prediction
        .percentageOfStageTime,

    40

);

assert.equal(

    accumulated.stages.orientation
        .percentageOfStageTime,

    60

);

console.log(
    "PASS: Stage distribution percentages"
);


// TEST 9 — UNATTRIBUTED TIME

assert.equal(

    accumulated.averageMeasuredStageTimeMs,

    10

);

assert.equal(

    accumulated.averageUnattributedTimeMs,

    2

);

assert.equal(

    accumulated.detailedFrames.averageTimeMs,

    12

);

console.log(
    "PASS: Unattributed frame time"
);


// TEST 10 — ZERO CALL STAGES

assert.equal(

    accumulated.stages.earthOcclusion
        .averageTimePerCallMs,

    0

);

assert.equal(

    accumulated.stages.earthOcclusion
        .percentageOfStageTime,

    0

);

console.log(
    "PASS: Zero call stages handled"
);


// TEST 11 — REUSABLE PROFILE IDENTITY

const reusable =
    createCPUFrameProfile();

const originalStages =
    reusable.stages;

const originalPrediction =
    reusable.stages.prediction;


detailedProfiler.beginFrame();

detailedProfiler.beginStage(
    "prediction"
);

now += 4;

detailedProfiler.endStage();


const reusedResult =
    detailedProfiler.endFrame(
        reusable
    );


assert.equal(
    reusedResult,
    reusable
);

assert.equal(
    reusable.stages,
    originalStages
);

assert.equal(
    reusable.stages.prediction,
    originalPrediction
);

assert.equal(
    reusable.stages.prediction.totalTimeMs,
    4
);

console.log(
    "PASS: Reusable profile preserves object identity"
);


// TEST 12 — REUSABLE PROFILE CLEARS STALE DATA

normalProfiler.beginFrame();

now += 2;

normalProfiler.endFrame(
    reusable
);

assert.equal(
    reusable.detailedSample,
    false
);

assert.equal(
    reusable.stageTotalTimeMs,
    0
);

for (const stage of CPU_PROFILE_STAGES) {

    assert.equal(
        reusable.stages[stage].calls,
        0
    );

    assert.equal(
        reusable.stages[stage].totalTimeMs,
        0
    );

}

console.log(
    "PASS: Reusable profile clears stale stage data"
);


// TEST 13 — ACCUMULATOR DOES NOT RETAIN PROFILE

accumulator.reset();

detailedProfiler.beginFrame();

detailedProfiler.beginStage(
    "prediction"
);

now += 7;

detailedProfiler.endStage();

detailedProfiler.endFrame(
    reusable
);

accumulator.record(
    reusable
);


// OVERWRITE ORIGINAL PROFILE

detailedProfiler.beginFrame();

detailedProfiler.beginStage(
    "prediction"
);

now += 20;

detailedProfiler.endStage();

detailedProfiler.endFrame(
    reusable
);


const independent =
    accumulator.summarize();

assert.equal(

    independent.stages.prediction.totalTimeMs,

    7

);

console.log(
    "PASS: Accumulator consumes reusable profile safely"
);


// TEST 14 — REPORT AND RESET

const previousReport =
    accumulator.summarizeAndReset();

assert.equal(
    previousReport.totalFrames,
    1
);

assert.equal(
    accumulator.getFrameCount(),
    0
);

const cleared =
    accumulator.summarize();

assert.equal(
    cleared.totalFrames,
    0
);

assert.equal(
    cleared.averageMeasuredStageTimeMs,
    0
);

assert.equal(
    cleared.averageUnattributedTimeMs,
    0
);

console.log(
    "PASS: Report and interval reset"
);


// TEST 15 — REPORT INDEPENDENCE

recordDetailedFrame(
    50,
    25
);

assert.equal(

    previousReport.stages.prediction.totalTimeMs,

    7

);

console.log(
    "PASS: Previous interval report remains independent"
);


// TEST 16 — INVALID FRAME TIME

for (const invalidTime of [

    -1,

    NaN,

    Infinity,

]) {

    const invalidProfile =
        createCPUFrameProfile();

    invalidProfile.totalTimeMs =
        invalidTime;

    assert.throws(

        () => accumulator.record(
            invalidProfile
        ),

        RangeError

    );

}

console.log(
    "PASS: Invalid frame times rejected"
);


// TEST 17 — REPEATED INTERVAL REPORTING

for (let interval = 0; interval < 100; interval++) {

    accumulator.reset();

    for (let frame = 0; frame < 720; frame++) {

        recordNormalFrame(5);

    }

    for (let sample = 0; sample < 12; sample++) {

        recordDetailedFrame(
            2,
            3,
            1
        );

    }

    const report =
        accumulator.summarizeAndReset();

    assert.equal(
        report.totalFrames,
        732
    );

    assert.equal(
        report.normalFrames.averageTimeMs,
        5
    );

    assert.equal(
        report.detailedFrames.averageTimeMs,
        6
    );

    assert.equal(
        report.stages.prediction.totalCalls,
        12
    );

    assert.equal(
        accumulator.getFrameCount(),
        0
    );

}

console.log(
    "PASS: 100 repeated reporting intervals"
);


// FINAL REPORT

console.log(
    "\nAll 17 CPU profile accumulator tests passed."
);