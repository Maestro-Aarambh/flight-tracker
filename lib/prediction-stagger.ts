// TIMESTAMP PRECISION TOLERANCE

const TIME_EPSILON_SECONDS = 1e-6;


// DETERMINISTIC AIRCRAFT HASH

export function hashAircraftIdentity(
    icao24: string
): number {

    // FNV-1a 32-bit hash

    let hash = 2166136261;

    for (let i = 0; i < icao24.length; i++) {

        hash ^= icao24.charCodeAt(i);

        hash = Math.imul(
            hash,
            16777619
        );

    }

    return hash >>> 0;

}


// NORMALIZED SCHEDULING PHASE

export function getAircraftSchedulingPhase(
    icao24: string
): number {

    return (

        hashAircraftIdentity(icao24) /

        0x100000000

    );

}


// AIRCRAFT REFRESH OFFSET

export function calculateAircraftRefreshOffset(
    icao24: string,
    intervalSeconds: number
): number {

    if (
        !Number.isFinite(intervalSeconds) ||
        intervalSeconds <= 0
    ) {

        throw new RangeError(
            "Invalid prediction interval"
        );

    }

    return (

        getAircraftSchedulingPhase(icao24) *

        intervalSeconds

    );

}


// CALCULATE NEXT ALIGNED REFRESH DEADLINE

export function calculateNextPredictionDeadline(
    currentTimeSeconds: number,
    intervalSeconds: number,
    phase: number
): number {


    // VALIDATE INPUT

    if (!Number.isFinite(currentTimeSeconds)) {

        throw new RangeError(
            "Invalid prediction timestamp"
        );

    }

    if (
        !Number.isFinite(intervalSeconds) ||
        intervalSeconds <= TIME_EPSILON_SECONDS
    ) {

        throw new RangeError(
            "Invalid prediction interval"
        );

    }

    if (
        !Number.isFinite(phase) ||
        phase < 0 ||
        phase >= 1
    ) {

        throw new RangeError(
            "Invalid scheduling phase"
        );

    }


    // CALCULATE AIRCRAFT-SPECIFIC OFFSET

    const offset =
        phase * intervalSeconds;


    // FIND CURRENT SCHEDULING CYCLE

    const cycle = Math.floor(

        (
            currentTimeSeconds -
            offset
        ) /

        intervalSeconds

    );


    // CALCULATE NEXT DEADLINE

    let deadline =

        (cycle + 1) *

        intervalSeconds +

        offset;


    // HANDLE FLOATING-POINT BOUNDARIES

    if (

        deadline <=

        currentTimeSeconds +
        TIME_EPSILON_SECONDS

    ) {

        deadline += intervalSeconds;

    }


    // ENSURE A VALID FUTURE DEADLINE

    if (
        !Number.isFinite(deadline) ||
        deadline <= currentTimeSeconds
    ) {

        throw new RangeError(
            "Unable to calculate prediction deadline"
        );

    }

    return deadline;

}