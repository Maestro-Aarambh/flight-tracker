import type {
    AircraftPredictionState,
    CachedCartesianPosition,
} from "./aircraft-prediction-cache";


// CLAMP INTERPOLATION FACTOR

export function clampInterpolationFactor(
    factor: number
): number {

    if (!Number.isFinite(factor)) {
        return 0;
    }

    return Math.max(
        0,
        Math.min(1, factor)
    );

}


// CALCULATE TIME-BASED INTERPOLATION FACTOR

export function calculateInterpolationFactor(
    startTimeSeconds: number,
    endTimeSeconds: number,
    currentTimeSeconds: number
): number {

    if (
        !Number.isFinite(startTimeSeconds) ||
        !Number.isFinite(endTimeSeconds) ||
        !Number.isFinite(currentTimeSeconds)
    ) {
        return 0;
    }

    const duration =
        endTimeSeconds - startTimeSeconds;

    if (
        !Number.isFinite(duration) ||
        duration <= 0
    ) {
        return 0;
    }

    const elapsed =
        currentTimeSeconds - startTimeSeconds;

    // BEFORE INTERPOLATION WINDOW

    if (elapsed <= 0) {
        return 0;
    }

    // AFTER INTERPOLATION WINDOW

    if (elapsed >= duration) {
        return 1;
    }

    return elapsed / duration;

}


// COPY CARTESIAN POSITION WITHOUT ALLOCATION

export function copyCartesianPosition<
    T extends CachedCartesianPosition
>(
    source: CachedCartesianPosition,
    target: T
): T {

    target.x = source.x;
    target.y = source.y;
    target.z = source.z;

    return target;

}


// ALLOCATION-FREE CARTESIAN INTERPOLATION

export function writeInterpolatedCartesianPosition<
    T extends CachedCartesianPosition
>(
    start: CachedCartesianPosition,
    end: CachedCartesianPosition,
    factor: number,
    target: T
): T {

    const alpha =
        clampInterpolationFactor(factor);


    // EXACT START POSITION

    if (alpha === 0) {

        return copyCartesianPosition(
            start,
            target
        );

    }


    // EXACT END POSITION

    if (alpha === 1) {

        return copyCartesianPosition(
            end,
            target
        );

    }


    // LINEAR INTERPOLATION

    target.x =
        start.x + (end.x - start.x) * alpha;

    target.y =
        start.y + (end.y - start.y) * alpha;

    target.z =
        start.z + (end.z - start.z) * alpha;


    return target;

}


// READ INTERPOLATED AIRCRAFT PREDICTION

export function writeCachedAircraftPosition<
    T extends CachedCartesianPosition
>(
    state: AircraftPredictionState,
    currentTimeSeconds: number,
    target: T
): boolean {


    // NEVER CONSUME UNINITIALIZED
    // OR INVALIDATED PREDICTION DATA

    if (!state.initialized) {
        return false;
    }


    // VALIDATE INTERPOLATION WINDOW

    if (
        !Number.isFinite(state.startTimeSeconds) ||
        !Number.isFinite(state.endTimeSeconds) ||
        !Number.isFinite(currentTimeSeconds) ||
        state.endTimeSeconds <= state.startTimeSeconds
    ) {
        return false;
    }


    // CALCULATE INTERPOLATION PROGRESS

    const factor =
        calculateInterpolationFactor(
            state.startTimeSeconds,
            state.endTimeSeconds,
            currentTimeSeconds
        );


    // WRITE POSITION INTO EXISTING OBJECT

    writeInterpolatedCartesianPosition(
        state.startPosition,
        state.endPosition,
        factor,
        target
    );


    return true;

}