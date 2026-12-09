import assert from "node:assert/strict";

import {
    CPUProfiler,
    CPU_PROFILE_STAGES,
} from "../lib/cpu-profiler";


// TEST 1 — DEFAULT DISABLED

const disabledProfiler =
    new CPUProfiler();

assert.equal(
    disabledProfiler.isEnabled(),
    false
);

assert.equal(
    disabledProfiler.beginFrame(),
    false
);

assert.equal(
    disabledProfiler.endFrame(),
    null
);

console.log(
    "PASS: Profiler disabled by default"
);


// TEST 2 — INVALID SAMPLE INTERVAL

for (const interval of [

    0,

    -1,

    1.5,

    NaN,

    Infinity,

]) {

    assert.throws(

        () => new CPUProfiler({

            enabled: true,

            sampleEveryNFrames: interval,

        }),

        RangeError

    );

}

console.log(
    "PASS: Invalid sample intervals rejected"
);


// TEST 3 — DISABLED CLOCK OVERHEAD

let clockCalls = 0;

const inactiveProfiler =
    new CPUProfiler(

        {
            enabled: false,
            sampleEveryNFrames: 1,
        },

        () => {

            clockCalls++;

            return 0;

        }

    );

inactiveProfiler.beginFrame();

inactiveProfiler.beginStage(
    "prediction"
);

inactiveProfiler.endStage();

inactiveProfiler.endFrame();

assert.equal(clockCalls, 0);

console.log(
    "PASS: Disabled profiler avoids clock calls"
);


// TEST 4 — TOTAL FRAME TIMING

let now = 0;

const profiler = new CPUProfiler(

    {
        enabled: true,
        sampleEveryNFrames: 1,
    },

    () => now

);

profiler.beginFrame();

now += 8;

const frame = profiler.endFrame();

assert.ok(frame);

assert.equal(
    frame.totalTimeMs,
    8
);

assert.equal(
    frame.frameNumber,
    1
);

console.log(
    "PASS: Total CPU frame timing"
);


// TEST 5 — DETAILED STAGE TIMING

profiler.beginFrame();

profiler.beginStage(
    "prediction"
);

now += 3;

profiler.endStage();

profiler.beginStage(
    "orientation"
);

now += 2;

profiler.endStage();

const detailed = profiler.endFrame();

assert.ok(detailed);

assert.equal(
    detailed.stages.prediction.totalTimeMs,
    3
);

assert.equal(
    detailed.stages.orientation.totalTimeMs,
    2
);

assert.equal(
    detailed.stageTotalTimeMs,
    5
);

console.log(
    "PASS: Detailed stage timing"
);


// TEST 6 — REPEATED STAGE ACCUMULATION

profiler.beginFrame();

for (let i = 0; i < 1000; i++) {

    profiler.beginStage(
        "prediction"
    );

    now += 0.125;

    profiler.endStage();

}

const repeated =
    profiler.endFrame();

assert.ok(repeated);

assert.equal(
    repeated.stages.prediction.calls,
    1000
);

assert.equal(
    repeated.stages.prediction.totalTimeMs,
    125
);

console.log(
    "PASS: Repeated stage accumulation"
);


// TEST 7 — SAMPLING FREQUENCY

const sampledProfiler =
    new CPUProfiler(

        {
            enabled: true,
            sampleEveryNFrames: 60,
        },

        () => now

    );

let detailedSamples = 0;

for (let i = 1; i <= 180; i++) {

    const isSample =
        sampledProfiler.beginFrame();

    if (isSample) {

        detailedSamples++;

        assert.equal(
            i % 60,
            0
        );

    }

    now++;

    sampledProfiler.endFrame();

}

assert.equal(
    detailedSamples,
    3
);

console.log(
    "PASS: Detailed sampling frequency"
);


// TEST 8 — UNSAMPLED STAGES

sampledProfiler.beginFrame();

sampledProfiler.beginStage(
    "prediction"
);

now += 10;

sampledProfiler.endStage();

const unsampled =
    sampledProfiler.endFrame();

assert.ok(unsampled);

assert.equal(
    unsampled.detailedSample,
    false
);

assert.equal(
    unsampled.totalTimeMs,
    10
);

assert.equal(
    unsampled.stages.prediction.calls,
    0
);

assert.equal(
    unsampled.stageTotalTimeMs,
    0
);

console.log(
    "PASS: Unsampled stages ignored"
);


// TEST 9 — FRAME STAGE RESET

profiler.beginFrame();

profiler.beginStage(
    "prediction"
);

now += 5;

profiler.endStage();

profiler.endFrame();

profiler.beginFrame();

const cleanFrame =
    profiler.endFrame();

assert.ok(cleanFrame);

for (const stage of CPU_PROFILE_STAGES) {

    assert.equal(
        cleanFrame.stages[stage].calls,
        0
    );

    assert.equal(
        cleanFrame.stages[stage].totalTimeMs,
        0
    );

}

console.log(
    "PASS: Stage counters reset each frame"
);


// TEST 10 — NESTED STAGE PROTECTION

profiler.beginFrame();

profiler.beginStage(
    "prediction"
);

assert.throws(

    () => profiler.beginStage(
        "orientation"
    ),

    /already active/

);

profiler.endStage();

profiler.endFrame();

console.log(
    "PASS: Nested stage protection"
);


// TEST 11 — UNFINISHED STAGE PROTECTION

profiler.beginFrame();

profiler.beginStage(
    "prediction"
);

assert.throws(

    () => profiler.endFrame(),

    /Unfinished profiling stage/

);

profiler.endStage();

profiler.endFrame();

console.log(
    "PASS: Unfinished stage protection"
);


// TEST 12 — INVALID FRAME LIFECYCLE

profiler.beginFrame();

assert.throws(

    () => profiler.beginFrame(),

    /still active/

);

profiler.endFrame();

assert.throws(

    () => profiler.endFrame(),

    /No active profiling frame/

);

console.log(
    "PASS: Invalid frame lifecycle rejected"
);


// TEST 13 — PROFILE SNAPSHOT INDEPENDENCE

profiler.beginFrame();

profiler.beginStage(
    "prediction"
);

now += 10;

profiler.endStage();

const original =
    profiler.endFrame();

assert.ok(original);

profiler.beginFrame();

profiler.beginStage(
    "prediction"
);

now += 25;

profiler.endStage();

const next =
    profiler.endFrame();

assert.ok(next);

assert.equal(
    original.stages.prediction.totalTimeMs,
    10
);

assert.equal(
    next.stages.prediction.totalTimeMs,
    25
);

console.log(
    "PASS: Profile snapshot independence"
);


// TEST 14 — PROFILER RESET

profiler.reset();

profiler.beginFrame();

const resetFrame =
    profiler.endFrame();

assert.ok(resetFrame);

assert.equal(
    resetFrame.frameNumber,
    1
);

assert.equal(
    resetFrame.stageTotalTimeMs,
    0
);

console.log(
    "PASS: Profiler reset"
);


// TEST 15 — UNATTRIBUTED FRAME TIME

profiler.beginFrame();

now += 2;

profiler.beginStage(
    "prediction"
);

now += 5;

profiler.endStage();

now += 3;

const overheadFrame =
    profiler.endFrame();

assert.ok(overheadFrame);

assert.equal(
    overheadFrame.totalTimeMs,
    10
);

assert.equal(
    overheadFrame.stageTotalTimeMs,
    5
);

assert.equal(

    overheadFrame.totalTimeMs -
    overheadFrame.stageTotalTimeMs,

    5

);

console.log(
    "PASS: Unattributed CPU frame time"
);


// FINAL REPORT

console.log(
    "\nAll 15 CPU profiler tests passed."
);