import assert from "node:assert/strict";

import {
    hashAircraftIdentity,
    getAircraftSchedulingPhase,
    calculateAircraftRefreshOffset,
    calculateNextPredictionDeadline,
} from "../lib/prediction-stagger";


// TEST 1 — DETERMINISTIC HASH

assert.equal(

    hashAircraftIdentity("80162f"),

    hashAircraftIdentity("80162f")

);

console.log("PASS: Deterministic aircraft hash");


// TEST 2 — UNSIGNED HASH RANGE

for (let i = 0; i < 10_000; i++) {

    const hash =
        hashAircraftIdentity(
            i.toString(16)
        );

    assert.ok(hash >= 0);
    assert.ok(hash <= 0xffffffff);
    assert.ok(Number.isInteger(hash));

}

console.log("PASS: Unsigned hash range");


// TEST 3 — DIFFERENT AIRCRAFT PHASES

const phaseA =
    getAircraftSchedulingPhase("abc123");

const phaseB =
    getAircraftSchedulingPhase("def456");

assert.notEqual(phaseA, phaseB);

console.log("PASS: Different aircraft scheduling phases");


// TEST 4 — NORMALIZED PHASE RANGE

for (let i = 0; i < 10_000; i++) {

    const phase =
        getAircraftSchedulingPhase(
            i.toString(16)
        );

    assert.ok(phase >= 0);
    assert.ok(phase < 1);

}

console.log("PASS: Normalized scheduling phase range");


// TEST 5 — STABLE AIRCRAFT PHASE

for (let i = 0; i < 1000; i++) {

    assert.equal(

        getAircraftSchedulingPhase("abc123"),

        phaseA

    );

}

console.log("PASS: Stable aircraft scheduling phase");


// TEST 6 — REFRESH OFFSET

const offset =
    calculateAircraftRefreshOffset(
        "abc123",
        0.2
    );

assert.ok(offset >= 0);
assert.ok(offset < 0.2);

assert.equal(
    offset,
    phaseA * 0.2
);

console.log("PASS: Aircraft refresh offset");


// TEST 7 — INVALID INTERVALS

for (const interval of [

    0,
    -1,
    NaN,
    Infinity,

]) {

    assert.throws(

        () => calculateAircraftRefreshOffset(
            "abc123",
            interval
        ),

        RangeError

    );

    assert.throws(

        () => calculateNextPredictionDeadline(
            1000,
            interval,
            0.5
        ),

        RangeError

    );

}

console.log("PASS: Invalid intervals rejected");


// TEST 8 — INVALID SCHEDULING PHASES

for (const phase of [

    -0.1,
    1,
    2,
    NaN,
    Infinity,

]) {

    assert.throws(

        () => calculateNextPredictionDeadline(
            1000,
            0.2,
            phase
        ),

        RangeError

    );

}

console.log("PASS: Invalid scheduling phases rejected");


// TEST 9 — INVALID TIMESTAMPS

for (const time of [

    NaN,
    Infinity,
    -Infinity,

]) {

    assert.throws(

        () => calculateNextPredictionDeadline(
            time,
            0.2,
            0.5
        ),

        RangeError

    );

}

console.log("PASS: Invalid timestamps rejected");


// TEST 10 — FIRST ALIGNED DEADLINE

const deadline =
    calculateNextPredictionDeadline(
        1000,
        0.2,
        0.5
    );

assert.ok(

    Math.abs(deadline - 1000.1) < 1e-9

);

console.log("PASS: First aligned deadline");


// TEST 11 — EXACT DEADLINE BOUNDARY

const followingDeadline =
    calculateNextPredictionDeadline(
        deadline,
        0.2,
        0.5
    );

assert.ok(

    Math.abs(

        followingDeadline -
        deadline -
        0.2

    ) < 1e-9

);

console.log("PASS: Exact deadline boundary");


// TEST 12 — FUTURE DEADLINES

for (let i = 0; i < 10_000; i++) {

    const time =
        1000 + i / 144;

    const nextDeadline =
        calculateNextPredictionDeadline(
            time,
            0.2,
            phaseA
        );

    assert.ok(nextDeadline > time);

    assert.ok(

        nextDeadline - time <=
        0.2 + 1e-6

    );

}

console.log("PASS: Deadlines remain in future");


// TEST 13 — UNIX TIMESTAMP PRECISION

const unixTime = 1_800_000_000.123;

const unixDeadline =
    calculateNextPredictionDeadline(
        unixTime,
        0.2,
        phaseA
    );

assert.ok(unixDeadline > unixTime);

assert.ok(

    unixDeadline - unixTime <=
    0.2 + 1e-6

);

console.log("PASS: Unix timestamp precision");


// TEST 14 — ALL SIMULATION FREQUENCIES

for (const frequency of [
    5,
    10,
    20,
    30,
]) {

    const interval = 1 / frequency;

    const nextDeadline =
        calculateNextPredictionDeadline(
            unixTime,
            interval,
            phaseA
        );

    assert.ok(nextDeadline > unixTime);

    assert.ok(

        nextDeadline - unixTime <=
        interval + 1e-6

    );

}

console.log("PASS: All simulation frequencies");


// TEST 15 — DELAYED FRAME RECOVERY

const delayedTime = 1015.75;

const delayedDeadline =
    calculateNextPredictionDeadline(
        delayedTime,
        0.2,
        phaseA
    );

assert.ok(delayedDeadline > delayedTime);

assert.ok(

    delayedDeadline - delayedTime <=
    0.2 + 1e-6

);

console.log("PASS: Delayed frame recovery");


// TEST 16 — SCHEDULING DRIFT PREVENTION

let currentDeadline =
    calculateNextPredictionDeadline(
        1000,
        0.2,
        0.35
    );

const initialDeadline =
    currentDeadline;

for (let i = 0; i < 1000; i++) {

    // Simulate refresh execution occurring
    // slightly after the scheduled deadline.

    const delayedExecution =
        currentDeadline + 0.005;

    currentDeadline =
        calculateNextPredictionDeadline(
            delayedExecution,
            0.2,
            0.35
        );

}

const expectedDeadline =

    initialDeadline +

    1000 * 0.2;

assert.ok(

    Math.abs(

        currentDeadline -
        expectedDeadline

    ) < 1e-8

);

console.log("PASS: Scheduling drift prevented");


// TEST 17 — GLOBAL POPULATION DISTRIBUTION

const population = 12_032;

const bucketCount = 16;

const buckets =
    new Array<number>(bucketCount).fill(0);

for (let i = 0; i < population; i++) {

    const icao24 =
        i.toString(16).padStart(6, "0");

    const phase =
        getAircraftSchedulingPhase(
            icao24
        );

    const bucket =
        Math.floor(
            phase * bucketCount
        );

    buckets[bucket]++;

}

assert.equal(

    buckets.reduce(
        (total, count) => total + count,
        0
    ),

    population

);

assert.ok(

    buckets.every(
        (count) => count > 0
    )

);

const averageBucket =
    population / bucketCount;

const maximumBucket =
    Math.max(...buckets);

const minimumBucket =
    Math.min(...buckets);

assert.ok(

    maximumBucket <
    averageBucket * 1.5

);

assert.ok(

    minimumBucket >
    averageBucket * 0.5

);

console.log("PASS: Global aircraft scheduling distribution");


// TEST 18 — REPEATED GLOBAL SCHEDULING

let scheduledAircraft = 0;

for (let i = 0; i < population; i++) {

    const icao24 =
        i.toString(16).padStart(6, "0");

    const phase =
        getAircraftSchedulingPhase(
            icao24
        );

    const nextDeadline =
        calculateNextPredictionDeadline(
            unixTime,
            0.2,
            phase
        );

    assert.ok(nextDeadline > unixTime);

    scheduledAircraft++;

}

assert.equal(
    scheduledAircraft,
    population
);

console.log("PASS: Global population deadlines");


// DISTRIBUTION REPORT

console.table(

    buckets.map(
        (aircraft, index) => ({

            bucket: index,

            aircraft,

            percentage:

                (
                    aircraft /
                    population *
                    100
                ).toFixed(2),

        })
    )

);

console.table({

    population,

    bucketCount,

    averageBucket,

    minimumBucket,

    maximumBucket,

    synchronizedRefreshCount:
        population,

    maximumBucketRefreshCount:
        maximumBucket,

    theoreticalPeakBucketReduction:

        `${
            (
                1 -
                maximumBucket /
                population
            ).toFixed(4)
        } ratio`,

});

console.log(

    "\nAll 18 prediction staggering tests passed."

);