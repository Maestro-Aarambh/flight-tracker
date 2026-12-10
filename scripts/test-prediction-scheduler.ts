import assert from "node:assert/strict";

import {

    SIMULATION_CONFIG,

    SIMULATION_POLICIES,

    frequencyToInterval,

    selectSimulationPolicy,

    hasSimulationPolicyChanged,

} from "../lib/prediction-scheduler";


// FLOATING-POINT COMPARISON

function assertApproximatelyEqual(

    actual: number,

    expected: number,

    tolerance = 1e-10

): void {

    assert.ok(

        Math.abs(actual - expected) <= tolerance,

        `Expected ${actual} to equal ${expected}`

    );

}


// TEST 1 — SIMULATION CONFIGURATION

assert.equal(
    SIMULATION_CONFIG.close.frequencyHz,
    30
);

assert.equal(
    SIMULATION_CONFIG.regional.frequencyHz,
    20
);

assert.equal(
    SIMULATION_CONFIG.continental.frequencyHz,
    10
);

assert.equal(
    SIMULATION_CONFIG.global.frequencyHz,
    5
);

console.log(
    "PASS: Simulation frequency configuration"
);


// TEST 2 — FREQUENCY CONVERSION

assertApproximatelyEqual(
    frequencyToInterval(30),
    1 / 30
);

assertApproximatelyEqual(
    frequencyToInterval(20),
    0.05
);

assertApproximatelyEqual(
    frequencyToInterval(10),
    0.1
);

assertApproximatelyEqual(
    frequencyToInterval(5),
    0.2
);

console.log(
    "PASS: Frequency-to-interval conversion"
);


// TEST 3 — INVALID FREQUENCIES

for (const frequency of [

    0,

    -1,

    NaN,

    Infinity,

    -Infinity,

]) {

    assert.throws(

        () => frequencyToInterval(frequency),

        RangeError

    );

}

console.log(
    "PASS: Invalid simulation frequencies rejected"
);


// TEST 4 — CLOSE-UP POLICY

assert.equal(

    selectSimulationPolicy(5.4).tier,

    "close"

);

assert.equal(

    selectSimulationPolicy(7).frequencyHz,

    30

);

console.log(
    "PASS: Close-up simulation policy"
);


// TEST 5 — REGIONAL POLICY

assert.equal(

    selectSimulationPolicy(10).tier,

    "regional"

);

assert.equal(

    selectSimulationPolicy(10).frequencyHz,

    20

);

console.log(
    "PASS: Regional simulation policy"
);


// TEST 6 — CONTINENTAL POLICY

assert.equal(

    selectSimulationPolicy(15).tier,

    "continental"

);

assert.equal(

    selectSimulationPolicy(15).frequencyHz,

    10

);

console.log(
    "PASS: Continental simulation policy"
);


// TEST 7 — GLOBAL POLICY

assert.equal(

    selectSimulationPolicy(22).tier,

    "global"

);

assert.equal(

    selectSimulationPolicy(22).frequencyHz,

    5

);

console.log(
    "PASS: Global simulation policy"
);


// TEST 8 — CLOSE-UP BOUNDARY

assert.equal(

    selectSimulationPolicy(8).tier,

    "close"

);

assert.equal(

    selectSimulationPolicy(8.001).tier,

    "regional"

);

console.log(
    "PASS: Close-up boundary"
);


// TEST 9 — REGIONAL BOUNDARY

assert.equal(

    selectSimulationPolicy(12).tier,

    "regional"

);

assert.equal(

    selectSimulationPolicy(12.001).tier,

    "continental"

);

console.log(
    "PASS: Regional boundary"
);


// TEST 10 — CONTINENTAL BOUNDARY

assert.equal(

    selectSimulationPolicy(18).tier,

    "continental"

);

assert.equal(

    selectSimulationPolicy(18.001).tier,

    "global"

);

console.log(
    "PASS: Continental boundary"
);


// TEST 11 — INVALID CAMERA DISTANCES

for (const distance of [

    0,

    -1,

    NaN,

    Infinity,

    -Infinity,

]) {

    assert.equal(

        selectSimulationPolicy(distance),

        SIMULATION_POLICIES.close

    );

}

console.log(
    "PASS: Invalid camera distances handled conservatively"
);


// TEST 12 — REUSABLE POLICY OBJECTS

assert.strictEqual(

    selectSimulationPolicy(22),

    selectSimulationPolicy(21)

);

assert.strictEqual(

    selectSimulationPolicy(10),

    SIMULATION_POLICIES.regional

);

console.log(
    "PASS: Simulation policy objects reused"
);


// TEST 13 — INITIAL POLICY CHANGE

assert.equal(

    hasSimulationPolicyChanged(

        null,

        SIMULATION_POLICIES.global

    ),

    true

);

console.log(
    "PASS: Initial simulation policy detected"
);


// TEST 14 — POLICY CHANGE DETECTION

assert.equal(

    hasSimulationPolicyChanged(

        SIMULATION_POLICIES.global,

        SIMULATION_POLICIES.regional

    ),

    true

);

console.log(
    "PASS: Simulation tier change detected"
);


// TEST 15 — UNCHANGED POLICY

assert.equal(

    hasSimulationPolicyChanged(

        selectSimulationPolicy(21),

        selectSimulationPolicy(22)

    ),

    false

);

console.log(
    "PASS: Unchanged simulation policy detected"
);


// TEST 16 — FREQUENCY CHANGE WITHIN TIER

assert.equal(

    hasSimulationPolicyChanged(

        SIMULATION_POLICIES.global,

        {

            tier: "global",

            frequencyHz: 8,

            intervalSeconds: 1 / 8,

        }

    ),

    true

);

console.log(
    "PASS: Frequency change within same tier detected"
);


// TEST 17 — COMPLETE ZOOM CYCLE

const distances = [

    22,

    15,

    10,

    5.4,

    10,

    15,

    22,

];

const expectedFrequencies = [

    5,

    10,

    20,

    30,

    20,

    10,

    5,

];

assert.deepEqual(

    distances.map(

        (distance) =>

            selectSimulationPolicy(distance)
                .frequencyHz

    ),

    expectedFrequencies

);

console.log(
    "PASS: Complete simulation zoom cycle"
);


// TEST 18 — REPEATED POLICY SELECTION

for (let i = 0; i < 100_000; i++) {

    assert.strictEqual(

        selectSimulationPolicy(22),

        SIMULATION_POLICIES.global

    );

}

console.log(
    "PASS: 100,000 repeated policy selections"
);


// REPORT

console.table(

    Object.values(SIMULATION_POLICIES).map(

        (policy) => ({

            tier: policy.tier,

            frequencyHz:
                policy.frequencyHz,

            intervalMs:

                (
                    policy.intervalSeconds *
                    1000
                ).toFixed(3),

        })

    )

);

console.log(
    "\nAll 18 prediction scheduler tests passed."
);