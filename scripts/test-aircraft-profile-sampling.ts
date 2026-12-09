import assert from "node:assert/strict";

import {
    AircraftProfileSampler,
    DEFAULT_AIRCRAFT_SAMPLE_STRIDE,
    validateSamplingStride,
    isFrameLevelProfileStage,
    estimateFullStageTimeMs,
} from "../lib/aircraft-profile-sampling";

import {
    CPU_PROFILE_STAGES,
    CPUProfiler,
    createCPUFrameProfile,
} from "../lib/cpu-profiler";


// TEST UTILITY

function collectSampledIndices(
    sampler: AircraftProfileSampler,
    population: number
): number[] {

    const indices: number[] = [];

    sampler.beginSampleFrame();

    for (let i = 0; i < population; i++) {

        if (sampler.shouldSampleAircraft(i)) {

            indices.push(i);

        }

    }

    return indices;

}


// TEST 1 — DEFAULT CONFIGURATION

const defaultSampler =
    new AircraftProfileSampler();

assert.equal(
    DEFAULT_AIRCRAFT_SAMPLE_STRIDE,
    16
);

assert.equal(
    defaultSampler.getStride(),
    16
);

console.log(
    "PASS: Default sampling stride"
);


// TEST 2 — INVALID SAMPLING STRIDES

for (const stride of [
    0,
    -1,
    1.5,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
]) {

    assert.throws(
        () => validateSamplingStride(stride),
        RangeError
    );

    assert.throws(
        () => new AircraftProfileSampler(stride),
        RangeError
    );

}

console.log(
    "PASS: Invalid sampling strides rejected"
);


// TEST 3 — FIRST SAMPLE FRAME

const sampler =
    new AircraftProfileSampler(16);

assert.deepEqual(
    collectSampledIndices(sampler, 64),
    [0, 16, 32, 48]
);

assert.equal(
    sampler.getActiveOffset(),
    0
);

console.log(
    "PASS: First sample frame"
);


// TEST 4 — ROTATING OFFSET

assert.deepEqual(
    collectSampledIndices(sampler, 64),
    [1, 17, 33, 49]
);

assert.deepEqual(
    collectSampledIndices(sampler, 64),
    [2, 18, 34, 50]
);

assert.equal(
    sampler.getActiveOffset(),
    2
);

console.log(
    "PASS: Rotating sampling offset"
);


// TEST 5 — COMPLETE POPULATION COVERAGE

const coverageSampler =
    new AircraftProfileSampler(16);

const coverage =
    new Map<number, number>();

for (let frame = 0; frame < 16; frame++) {

    const indices =
        collectSampledIndices(
            coverageSampler,
            1000
        );

    for (const index of indices) {

        coverage.set(
            index,
            (coverage.get(index) ?? 0) + 1
        );

    }

}

assert.equal(
    coverage.size,
    1000
);

for (const count of coverage.values()) {

    assert.equal(count, 1);

}

console.log(
    "PASS: Complete rotating population coverage"
);


// TEST 6 — OFFSET WRAPAROUND

assert.deepEqual(

    collectSampledIndices(
        coverageSampler,
        64
    ),

    [0, 16, 32, 48]

);

assert.equal(
    coverageSampler.getActiveOffset(),
    0
);

console.log(
    "PASS: Sampling offset wraparound"
);


// TEST 7 — GLOBAL WORKLOAD

const globalSampler =
    new AircraftProfileSampler(16);

const globalPopulation = 12_166;

const globalIndices =
    collectSampledIndices(
        globalSampler,
        globalPopulation
    );

assert.equal(
    globalIndices.length,
    761
);

assert.ok(
    globalIndices.every(
        (index) =>
            index >= 0 &&
            index < globalPopulation
    )
);

console.log(
    "PASS: Global workload sampling"
);


// TEST 8 — NON-DIVISIBLE POPULATION

const unevenSampler =
    new AircraftProfileSampler(4);

assert.deepEqual(
    collectSampledIndices(
        unevenSampler,
        10
    ),
    [0, 4, 8]
);

assert.deepEqual(
    collectSampledIndices(
        unevenSampler,
        10
    ),
    [1, 5, 9]
);

assert.deepEqual(
    collectSampledIndices(
        unevenSampler,
        10
    ),
    [2, 6]
);

assert.deepEqual(
    collectSampledIndices(
        unevenSampler,
        10
    ),
    [3, 7]
);

console.log(
    "PASS: Uneven population sampling"
);


// TEST 9 — SMALL POPULATION

const smallSampler =
    new AircraftProfileSampler(16);

let smallPopulationSamples = 0;

for (let frame = 0; frame < 16; frame++) {

    smallPopulationSamples +=

        collectSampledIndices(
            smallSampler,
            3
        ).length;

}

assert.equal(
    smallPopulationSamples,
    3
);

console.log(
    "PASS: Small population coverage"
);


// TEST 10 — EMPTY POPULATION

assert.deepEqual(

    collectSampledIndices(
        new AircraftProfileSampler(16),
        0
    ),

    []

);

console.log(
    "PASS: Empty population handled"
);


// TEST 11 — FULL SAMPLING MODE

const fullSampler =
    new AircraftProfileSampler(1);

assert.deepEqual(

    collectSampledIndices(
        fullSampler,
        5
    ),

    [0, 1, 2, 3, 4]

);

console.log(
    "PASS: Full sampling mode"
);


// TEST 12 — RESET SAMPLER

sampler.reset();

assert.deepEqual(

    collectSampledIndices(
        sampler,
        64
    ),

    [0, 16, 32, 48]

);

console.log(
    "PASS: Sampler reset"
);


// TEST 13 — FRAME-LEVEL STAGE IDENTIFICATION

for (const stage of CPU_PROFILE_STAGES) {

    const expected =

        stage === "cameraPreparation" ||

        stage === "bufferScheduling";

    assert.equal(

        isFrameLevelProfileStage(stage),

        expected

    );

}

console.log(
    "PASS: Frame-level stage identification"
);


// TEST 14 — FRAME-LEVEL ESTIMATES

assert.equal(

    estimateFullStageTimeMs(
        "cameraPreparation",
        0.125,
        16
    ),

    0.125

);

assert.equal(

    estimateFullStageTimeMs(
        "bufferScheduling",
        0.25,
        16
    ),

    0.25

);

console.log(
    "PASS: Frame-level times remain unchanged"
);


// TEST 15 — AIRCRAFT STAGE ESTIMATES

assert.equal(

    estimateFullStageTimeMs(
        "prediction",
        0.5,
        16
    ),

    8

);

assert.equal(

    estimateFullStageTimeMs(
        "orientation",
        0.25,
        16
    ),

    4

);

assert.equal(

    estimateFullStageTimeMs(
        "matrixWriting",
        0.125,
        16
    ),

    2

);

console.log(
    "PASS: Aircraft stage time estimates"
);


// TEST 16 — INVALID STAGE TIMES

for (const time of [
    -1,
    NaN,
    Infinity,
]) {

    assert.throws(

        () => estimateFullStageTimeMs(
            "prediction",
            time,
            16
        ),

        RangeError

    );

}

console.log(
    "PASS: Invalid stage times rejected"
);


// TEST 17 — PROFILER INTEGRATION

let now = 0;

const profiler =
    new CPUProfiler(

        {
            enabled: true,
            sampleEveryNFrames: 1,
        },

        () => now

    );

const integrationSampler =
    new AircraftProfileSampler(16);

const reusableProfile =
    createCPUFrameProfile();

profiler.beginFrame();

integrationSampler.beginSampleFrame();

let processedAircraft = 0;

let instrumentedAircraft = 0;


// CAMERA PREPARATION

profiler.beginStage(
    "cameraPreparation"
);

now += 2;

profiler.endStage();


// PROCESS ALL AIRCRAFT

for (let i = 0; i < 160; i++) {

    const instrument =

        integrationSampler
            .shouldSampleAircraft(i);

    if (instrument) {

        instrumentedAircraft++;

        profiler.beginStage(
            "prediction"
        );

    }


    // SIMULATE NORMAL AIRCRAFT PROCESSING

    processedAircraft++;

    now += 1;


    if (instrument) {

        profiler.endStage();

    }

}


// BUFFER SCHEDULING

profiler.beginStage(
    "bufferScheduling"
);

now += 3;

profiler.endStage();


const profile =
    profiler.endFrame(
        reusableProfile
    );

assert.ok(profile);

assert.equal(
    processedAircraft,
    160
);

assert.equal(
    instrumentedAircraft,
    10
);

assert.equal(
    profile.stages.prediction.calls,
    10
);

assert.equal(
    profile.stages.prediction.totalTimeMs,
    10
);

assert.equal(
    profile.totalTimeMs,
    165
);

assert.equal(
    profile.stageTotalTimeMs,
    15
);

assert.equal(

    estimateFullStageTimeMs(
        "prediction",
        profile.stages.prediction.totalTimeMs,
        16
    ),

    160

);

console.log(
    "PASS: Profiler integration preserves full processing"
);


// TEST 18 — REPEATED SAMPLING CYCLES

const repeatedSampler =
    new AircraftProfileSampler(16);

let totalSampled = 0;

for (let frame = 0; frame < 160; frame++) {

    totalSampled +=

        collectSampledIndices(
            repeatedSampler,
            1000
        ).length;

}

assert.equal(
    totalSampled,
    10_000
);

console.log(
    "PASS: Repeated sampling cycles"
);


// REPORT

console.table({

    population:
        globalPopulation,

    samplingStride:
        globalSampler.getStride(),

    instrumentedAircraft:
        globalIndices.length,

    uninstrumentedAircraft:
        globalPopulation -
        globalIndices.length,

    instrumentationReduction:

        `${(
            (
                1 -
                globalIndices.length /
                globalPopulation
            ) * 100
        ).toFixed(2)}%`,

});

console.log(
    "\nAll 18 aircraft profile sampling tests passed."
);