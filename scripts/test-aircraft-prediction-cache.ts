import assert from "node:assert/strict";

import {

    AircraftPredictionCache,

    createAircraftPredictionState,

    invalidateAircraftPredictionState,

} from "../lib/aircraft-prediction-cache";

import {

    SIMULATION_POLICIES,

} from "../lib/prediction-scheduler";


// TEST 1 — INITIAL STATE

const initialState =
    createAircraftPredictionState("abc123");

assert.equal(initialState.icao24, "abc123");

assert.equal(initialState.initialized, false);

assert.equal(initialState.sourceAircraft, null);

assert.equal(initialState.policy, null);

assert.equal(initialState.startTimeSeconds, 0);

assert.equal(initialState.endTimeSeconds, 0);

assert.equal(initialState.nextRefreshTimeSeconds, 0);

assert.deepEqual(

    initialState.startPosition,

    { x: 0, y: 0, z: 0 }

);

assert.deepEqual(

    initialState.endPosition,

    { x: 0, y: 0, z: 0 }

);

console.log("PASS: Initial prediction state");


// TEST 2 — INDEPENDENT ENDPOINTS

assert.notStrictEqual(

    initialState.startPosition,

    initialState.endPosition

);

initialState.startPosition.x = 5;

assert.equal(initialState.endPosition.x, 0);

console.log("PASS: Independent position endpoints");


// TEST 3 — EMPTY CACHE

const cache = new AircraftPredictionCache();

assert.equal(cache.size, 0);

assert.equal(cache.has("abc123"), false);

assert.equal(cache.get("abc123"), undefined);

console.log("PASS: Empty prediction cache");


// TEST 4 — CREATE CACHE ENTRY

const first = cache.getOrCreate("abc123");

assert.equal(cache.size, 1);

assert.equal(cache.has("abc123"), true);

assert.strictEqual(cache.get("abc123"), first);

console.log("PASS: Cache entry creation");


// TEST 5 — STATE REUSE

const repeated = cache.getOrCreate("abc123");

assert.strictEqual(first, repeated);

assert.equal(cache.size, 1);

console.log("PASS: Existing prediction state reused");


// TEST 6 — INDEPENDENT AIRCRAFT

const second = cache.getOrCreate("def456");

assert.notStrictEqual(first, second);

assert.notStrictEqual(

    first.startPosition,

    second.startPosition

);

assert.notStrictEqual(

    first.endPosition,

    second.endPosition

);

assert.equal(cache.size, 2);

console.log("PASS: Independent aircraft states");


// TEST 7 — PERSISTENT STATE VALUES

first.startPosition.x = 10;

first.startPosition.y = 20;

first.startPosition.z = 30;

first.startTimeSeconds = 100;

first.endTimeSeconds = 100.2;

first.nextRefreshTimeSeconds = 100.2;

first.policy = SIMULATION_POLICIES.global;

first.initialized = true;

const persistent = cache.getOrCreate("abc123");

assert.deepEqual(

    persistent.startPosition,

    { x: 10, y: 20, z: 30 }

);

assert.equal(persistent.startTimeSeconds, 100);

assert.equal(persistent.endTimeSeconds, 100.2);

assert.equal(persistent.initialized, true);

assert.strictEqual(

    persistent.policy,

    SIMULATION_POLICIES.global

);

console.log("PASS: Prediction values persist");


// TEST 8 — STATE INVALIDATION

invalidateAircraftPredictionState(first);

assert.equal(first.initialized, false);

assert.equal(first.policy, null);

assert.equal(first.sourceAircraft, null);

assert.equal(first.startTimeSeconds, 0);

assert.equal(first.endTimeSeconds, 0);

assert.equal(first.nextRefreshTimeSeconds, 0);

console.log("PASS: Prediction state invalidation");


// TEST 9 — INVALIDATION PRESERVES OBJECTS

const startReference = first.startPosition;

const endReference = first.endPosition;

invalidateAircraftPredictionState(first);

assert.strictEqual(

    first.startPosition,

    startReference

);

assert.strictEqual(

    first.endPosition,

    endReference

);

assert.strictEqual(

    cache.getOrCreate("abc123"),

    first

);

console.log("PASS: Invalidation preserves object identity");


// TEST 10 — SINGLE AIRCRAFT INVALIDATION

first.initialized = true;

second.initialized = true;

assert.equal(cache.invalidate("abc123"), true);

assert.equal(first.initialized, false);

assert.equal(second.initialized, true);

assert.equal(cache.invalidate("missing"), false);

console.log("PASS: Single aircraft invalidation");


// TEST 11 — INVALIDATE ALL AIRCRAFT

first.initialized = true;

second.initialized = true;

cache.invalidateAll();

assert.equal(first.initialized, false);

assert.equal(second.initialized, false);

assert.equal(cache.size, 2);

console.log("PASS: Global cache invalidation");


// TEST 12 — REMOVE AIRCRAFT

assert.equal(cache.delete("abc123"), true);

assert.equal(cache.has("abc123"), false);

assert.equal(cache.size, 1);

assert.equal(cache.delete("abc123"), false);

console.log("PASS: Aircraft removal");


// TEST 13 — RECREATE REMOVED AIRCRAFT

const recreated = cache.getOrCreate("abc123");

assert.notStrictEqual(recreated, first);

assert.equal(recreated.initialized, false);

assert.equal(cache.size, 2);

console.log("PASS: Removed aircraft recreated safely");


// TEST 14 — PRUNE INACTIVE AIRCRAFT

cache.getOrCreate("ghi789");

const activeAircraft = new Map([

    ["abc123", true],

    ["ghi789", true],

]);

const removed = cache.prune(activeAircraft);

assert.equal(removed, 1);

assert.equal(cache.has("def456"), false);

assert.equal(cache.has("abc123"), true);

assert.equal(cache.has("ghi789"), true);

assert.strictEqual(

    cache.get("abc123"),

    recreated

);

assert.equal(cache.size, 2);

console.log("PASS: Inactive aircraft pruned");


// TEST 15 — PRUNE EMPTY SNAPSHOT

assert.equal(

    cache.prune(new Map()),

    2

);

assert.equal(cache.size, 0);

console.log("PASS: Empty snapshot clears inactive states");


// TEST 16 — GLOBAL WORKLOAD

const globalCache =
    new AircraftPredictionCache();

const population = 12_032;

const activeGlobalAircraft =
    new Map<string, boolean>();

for (let i = 0; i < population; i++) {

    const icao24 =
        i.toString(16).padStart(6, "0");

    globalCache.getOrCreate(icao24);

    activeGlobalAircraft.set(icao24, true);

}

assert.equal(globalCache.size, population);

assert.equal(

    globalCache.prune(activeGlobalAircraft),

    0

);

console.log("PASS: Global aircraft workload");


// TEST 17 — REPEATED CACHE LOOKUPS

const references =

    Array.from(

        activeGlobalAircraft.keys(),

        (icao24) => ({

            icao24,

            state: globalCache.get(icao24),

        })

    );

for (let frame = 0; frame < 100; frame++) {

    for (const reference of references) {

        assert.strictEqual(

            globalCache.getOrCreate(
                reference.icao24
            ),

            reference.state

        );

    }

}

assert.equal(globalCache.size, population);

console.log(

    "PASS: 1,203,200 repeated state lookups"

);


// TEST 18 — LARGE POPULATION PRUNING

const remainingAircraft =
    new Map<string, boolean>();

for (let i = 0; i < 290; i++) {

    const icao24 =
        i.toString(16).padStart(6, "0");

    remainingAircraft.set(icao24, true);

}

const prunedAircraft =

    globalCache.prune(remainingAircraft);

assert.equal(

    prunedAircraft,

    population - 290

);

assert.equal(globalCache.size, 290);

console.log("PASS: Large population pruning");


// TEST 19 — COMPLETE CACHE CLEAR

globalCache.clear();

assert.equal(globalCache.size, 0);

console.log("PASS: Complete cache clear");


// REPORT

console.table({

    initialPopulation: population,

    remainingPopulation: 290,

    prunedAircraft,

    repeatedLookups: population * 100,

    finalCacheSize: globalCache.size,

});

console.log(

    "\nAll 19 aircraft prediction cache tests passed."

);