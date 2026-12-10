import type {
    ReconciledAircraft,
} from "./flight-reconciliation";

import type {
    SimulationPolicy,
} from "./prediction-scheduler";


// CARTESIAN POSITION

export interface CachedCartesianPosition {

    x: number;

    y: number;

    z: number;

}


// PERSISTENT AIRCRAFT PREDICTION STATE

export interface AircraftPredictionState {

    readonly icao24: string;

    sourceAircraft: ReconciledAircraft | null;

    policy: SimulationPolicy | null;

    initialized: boolean;

    readonly startPosition:
        CachedCartesianPosition;

    readonly endPosition:
        CachedCartesianPosition;

    startTimeSeconds: number;

    endTimeSeconds: number;

    nextRefreshTimeSeconds: number;

}


// CREATE CARTESIAN POSITION

function createCartesianPosition():
    CachedCartesianPosition {

    return {

        x: 0,

        y: 0,

        z: 0,

    };

}


// CREATE AIRCRAFT PREDICTION STATE

export function createAircraftPredictionState(
    icao24: string
): AircraftPredictionState {

    return {

        icao24,

        sourceAircraft: null,

        policy: null,

        initialized: false,

        startPosition:
            createCartesianPosition(),

        endPosition:
            createCartesianPosition(),

        startTimeSeconds: 0,

        endTimeSeconds: 0,

        nextRefreshTimeSeconds: 0,

    };

}


// INVALIDATE PREDICTION STATE

export function invalidateAircraftPredictionState(
    state: AircraftPredictionState
): void {

    state.initialized = false;

    state.sourceAircraft = null;

    state.policy = null;

    state.startTimeSeconds = 0;

    state.endTimeSeconds = 0;

    state.nextRefreshTimeSeconds = 0;

}


// AIRCRAFT PREDICTION CACHE

export class AircraftPredictionCache {

    private readonly states =

        new Map<
            string,
            AircraftPredictionState
        >();


    // GET EXISTING STATE

    get(
        icao24: string
    ): AircraftPredictionState | undefined {

        return this.states.get(icao24);

    }


    // GET OR CREATE STATE

    getOrCreate(
        icao24: string
    ): AircraftPredictionState {

        const existing =
            this.states.get(icao24);

        if (existing) {

            return existing;

        }

        const state =
            createAircraftPredictionState(
                icao24
            );

        this.states.set(

            icao24,

            state

        );

        return state;

    }


    // CHECK AIRCRAFT EXISTS

    has(
        icao24: string
    ): boolean {

        return this.states.has(icao24);

    }


    // REMOVE AIRCRAFT

    delete(
        icao24: string
    ): boolean {

        return this.states.delete(icao24);

    }


    // REMOVE AIRCRAFT NO LONGER
    // PRESENT IN THE CURRENT SNAPSHOT

    prune(
        activeAircraft:
            ReadonlyMap<string, unknown>
    ): number {

        let removedCount = 0;

        for (const icao24 of this.states.keys()) {

            if (!activeAircraft.has(icao24)) {

                this.states.delete(icao24);

                removedCount++;

            }

        }

        return removedCount;

    }


    // INVALIDATE SINGLE AIRCRAFT

    invalidate(
        icao24: string
    ): boolean {

        const state =
            this.states.get(icao24);

        if (!state) {

            return false;

        }

        invalidateAircraftPredictionState(
            state
        );

        return true;

    }


    // INVALIDATE ALL AIRCRAFT

    invalidateAll(): void {

        for (const state of this.states.values()) {

            invalidateAircraftPredictionState(
                state
            );

        }

    }


    // CURRENT CACHE SIZE

    get size(): number {

        return this.states.size;

    }


    // CLEAR ALL CACHED STATE

    clear(): void {

        this.states.clear();

    }

}