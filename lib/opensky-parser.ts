
import { FlightSchema, type Flight, type FlightSnapshot } from "./flight";

// Raw response structure from OpenSky
type OpenSkyStateVector = (
    | string
    | number
    | boolean
    | null
)[];

export interface OpenSkyResponse {
    time: number;
    states: OpenSkyStateVector[] | null;
}

// Safely extract a number from an array position
function getNumber(
    state: OpenSkyStateVector,
    index: number
): number | null {
    const value = state[index];

    return typeof value === "number" && Number.isFinite(value)
        ? value
        : null;
}

// Safely extract a string from an array position
function getString(
    state: OpenSkyStateVector,
    index: number
): string | null {
    const value = state[index];

    return typeof value === "string" ? value.trim() || null : null;
}

// Convert one OpenSky state vector into our internal Flight model
function parseStateVector(
    state: OpenSkyStateVector,
    snapshotTime: number
): Flight | null {
    if (state.length < 17) {
        return null;
    }

    const longitude = getNumber(state, 5);
    const latitude = getNumber(state, 6);

    // Aircraft without coordinates cannot be plotted on our globe
    if (longitude === null || latitude === null) {
        return null;
    }

    const sensorsValue = state[12];

    const sensors =
        sensorsValue === null
            ? null
            : Array.isArray(sensorsValue) &&
                sensorsValue.every(
                    (sensor) =>
                        typeof sensor === "number" &&
                        Number.isFinite(sensor)
                )
                ? sensorsValue
                : null;

    const candidate = {
        icao24: getString(state, 0),
        callsign: getString(state, 1),
        originCountry: getString(state, 2),

        timePosition: getNumber(state, 3),
        lastContact: getNumber(state, 4),

        longitude,
        latitude,

        baroAltitudeMeters: getNumber(state, 7),
        onGround: state[8],

        velocityMps: getNumber(state, 9),
        trueTrackDegrees: getNumber(state, 10),
        verticalRateMps: getNumber(state, 11),

        sensors,
        geoAltitudeMeters: getNumber(state, 13),
        squawk: getString(state, 14),
        spi: state[15],
        positionSource: getNumber(state, 16),

        snapshotTime,
    };

    const result = FlightSchema.safeParse(candidate);

    if (!result.success) {
        return null;
    }

    return result.data;
}

// Convert the complete OpenSky response
export function parseOpenSkyResponse(
    response: OpenSkyResponse
): FlightSnapshot {
    const flights: Flight[] = [];

    for (const state of response.states ?? []) {
        const flight = parseStateVector(state, response.time);

        if (flight !== null) {
            flights.push(flight);
        }
    }

    return {
        snapshotTime: response.time,
        flights,
    };
}
