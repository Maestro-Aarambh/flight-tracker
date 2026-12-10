import {
    FlightSchema,
    type Flight,
    type FlightSnapshot,
} from "./flight";


// RAW OPENSKY DATA

type OpenSkyStateVector = unknown[];

export interface OpenSkyResponse {
    time: number;
    states: unknown[] | null;
}


// TOP-LEVEL RESPONSE VALIDATION

export function isOpenSkyResponse(
    value: unknown
): value is OpenSkyResponse {

    if (
        typeof value !== "object" ||
        value === null
    ) {
        return false;
    }

    const candidate =
        value as Partial<OpenSkyResponse>;

    return (
        typeof candidate.time === "number" &&
        Number.isSafeInteger(candidate.time) &&
        candidate.time >= 0 &&
        (
            candidate.states === null ||
            Array.isArray(candidate.states)
        )
    );
}


// EXTRACT FINITE NUMBERS

function getNumber(
    state: OpenSkyStateVector,
    index: number
): number | null {

    const value = state[index];

    return (
        typeof value === "number" &&
        Number.isFinite(value)
    )
        ? value
        : null;
}


// EXTRACT NONEMPTY STRINGS

function getString(
    state: OpenSkyStateVector,
    index: number
): string | null {

    const value = state[index];

    return typeof value === "string"
        ? value.trim() || null
        : null;
}


// NORMALIZE ONE AIRCRAFT

function parseStateVector(
    value: unknown,
    snapshotTime: number
): Flight | null {

    if (
        !Array.isArray(value) ||
        value.length < 17
    ) {
        return null;
    }

    const state: OpenSkyStateVector = value;

    const longitude = getNumber(state, 5);
    const latitude = getNumber(state, 6);

    // Aircraft without coordinates cannot be rendered.

    if (
        longitude === null ||
        latitude === null
    ) {
        return null;
    }

    const sensorsValue = state[12];

    const sensors =
        Array.isArray(sensorsValue) &&
            sensorsValue.every(
                sensor =>
                    typeof sensor === "number" &&
                    Number.isFinite(sensor)
            )
            ? sensorsValue
            : null;


    // NORMALIZED AIRCRAFT

    const candidate = {

        // Provider provenance
        provider: "opensky",

        // Aircraft identity
        icao24: getString(state, 0),

        callsign: getString(state, 1),

        originCountry: getString(state, 2),

        // Observation timestamps
        timePosition: getNumber(state, 3),

        lastContact: getNumber(state, 4),

        // Geographic position
        longitude,

        latitude,

        // Movement telemetry
        baroAltitudeMeters: getNumber(state, 7),

        onGround: state[8],

        velocityMps: getNumber(state, 9),

        trueTrackDegrees: getNumber(state, 10),

        verticalRateMps: getNumber(state, 11),

        // Additional metadata
        sensors,

        geoAltitudeMeters: getNumber(state, 13),

        squawk: getString(state, 14),

        spi: state[15],

        positionSource: getNumber(state, 16),

        // Snapshot timestamp
        snapshotTime,

    };


    // VALIDATE NORMALIZED AIRCRAFT

    const result =
        FlightSchema.safeParse(candidate);

    return result.success
        ? result.data
        : null;
}


// NORMALIZE COMPLETE SNAPSHOT

export function parseOpenSkyResponse(
    response: OpenSkyResponse
): FlightSnapshot {

    if (!isOpenSkyResponse(response)) {
        throw new Error(
            "Invalid OpenSky response structure"
        );
    }

    const flights: Flight[] = [];

    for (const state of response.states ?? []) {

        const flight = parseStateVector(
            state,
            response.time
        );

        if (flight !== null) {
            flights.push(flight);
        }
    }

    return {
        snapshotTime: response.time,
        flights,
    };
}