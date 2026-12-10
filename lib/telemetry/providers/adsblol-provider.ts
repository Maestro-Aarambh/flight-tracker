import { z } from "zod";

import {
    FlightSchema,
    type Flight,
} from "../../flight";

import type {
    TelemetryProvider,
    TelemetryRequest,
    TelemetrySnapshot,
    TelemetryBoundingBox,
} from "../types";

import type {
    AdsblolProviderConfig,
} from "../config";

import {
    TelemetryProviderError,
    createTelemetryHTTPError,
    normalizeTelemetryError,
} from "../errors";


// CONSTANTS

const BASE_URL = "https://api.adsb.lol";

const FEET_TO_METERS = 0.3048;

const KNOTS_TO_MPS = 1852 / 3600;

const FEET_PER_MINUTE_TO_MPS = 0.3048 / 60;

const EARTH_RADIUS_NM = 6371000 / 1852;

const MAX_RADIUS_NM = 250;


// RESPONSE VALIDATION

const ResponseSchema = z.object({

    msg: z.literal("No error"),

    now: z.number().finite().positive(),

    total: z.number().int().nonnegative(),

    ac: z.array(z.unknown()),

});


// INDIVIDUAL AIRCRAFT VALIDATION

const AircraftSchema = z.object({

    hex: z.string().trim().regex(/^[0-9a-fA-F]{6}$/),

    flight: z.string().optional(),

    lat: z.number().min(-90).max(90),

    lon: z.number().min(-180).max(180),

    alt_baro: z.union([
        z.number(),
        z.literal("ground"),
    ]).optional(),

    alt_geom: z.number().optional(),

    gs: z.number().nonnegative().optional(),

    track: z.number().min(0).max(360).optional(),

    baro_rate: z.number().optional(),

    geom_rate: z.number().optional(),

    seen: z.number().nonnegative().optional(),

    seen_pos: z.number().nonnegative().optional(),

    squawk: z.string().optional(),

    spi: z.union([
        z.literal(0),
        z.literal(1),
    ]).optional(),

});


// CONVERT OPTIONAL MEASUREMENTS

function convertMeasurement(
    value: number | undefined,
    multiplier: number
): number | null {

    return value === undefined
        ? null
        : value * multiplier;
}


// RECONSTRUCT OBSERVATION TIMESTAMP

function observationTimestamp(
    snapshotTime: number,
    ageSeconds: number | undefined
): number | null {

    if (ageSeconds === undefined) {
        return null;
    }

    const timestamp = snapshotTime - ageSeconds;

    return timestamp >= 0
        ? timestamp
        : null;
}


// NORMALIZE ONE AIRCRAFT

export function normalizeAdsblolAircraft(
    raw: unknown,
    snapshotTime: number
): Flight | null {

    const parsed = AircraftSchema.safeParse(raw);

    if (!parsed.success) {
        return null;
    }

    const aircraft = parsed.data;

    // Without barometric altitude or an explicit
    // ground indicator, ground status is unknown.

    if (aircraft.alt_baro === undefined) {
        return null;
    }

    const onGround =
        aircraft.alt_baro === "ground";

    const verticalRate =
        aircraft.geom_rate ?? aircraft.baro_rate;

    const candidate = {

        provider: "adsblol",

        icao24: aircraft.hex.toLowerCase(),

        callsign: aircraft.flight?.trim() || null,

        originCountry: null,

        longitude: aircraft.lon,

        latitude: aircraft.lat,

        baroAltitudeMeters:
            typeof aircraft.alt_baro === "number"
                ? aircraft.alt_baro * FEET_TO_METERS
                : null,

        geoAltitudeMeters: convertMeasurement(
            aircraft.alt_geom,
            FEET_TO_METERS
        ),

        velocityMps: convertMeasurement(
            aircraft.gs,
            KNOTS_TO_MPS
        ),

        trueTrackDegrees:
            aircraft.track ?? null,

        verticalRateMps: convertMeasurement(
            verticalRate,
            FEET_PER_MINUTE_TO_MPS
        ),

        onGround,

        timePosition: observationTimestamp(
            snapshotTime,
            aircraft.seen_pos
        ),

        lastContact: observationTimestamp(
            snapshotTime,
            aircraft.seen
        ),

        sensors: null,

        squawk: aircraft.squawk ?? null,

        spi: aircraft.spi === undefined
            ? null
            : aircraft.spi === 1,

        positionSource: null,

        snapshotTime,

    };

    const result = FlightSchema.safeParse(candidate);

    return result.success
        ? result.data
        : null;
}


// NORMALIZE COMPLETE RESPONSE

export function normalizeAdsblolResponse(
    raw: unknown,
    receivedAt: number
): TelemetrySnapshot {

    const parsed = ResponseSchema.safeParse(raw);

    if (!parsed.success) {
        throw new TelemetryProviderError({
            provider: "adsblol",
            code: "INVALID_RESPONSE",
            message: "Invalid ADSB.lol response",
        });
    }

    const response = parsed.data;

    if (response.total !== response.ac.length) {
        throw new TelemetryProviderError({
            provider: "adsblol",
            code: "INVALID_RESPONSE",
            message: "ADSB.lol aircraft count mismatch",
        });
    }

    // ADSB.lol uses Unix milliseconds.
    // Our internal representation uses Unix seconds.

    const snapshotTime = response.now / 1000;

    const flights: Flight[] = [];

    for (const rawAircraft of response.ac) {

        const flight = normalizeAdsblolAircraft(
            rawAircraft,
            snapshotTime
        );

        if (flight !== null) {
            flights.push(flight);
        }
    }

    return {
        provider: "adsblol",
        snapshotTime,
        receivedAt,
        flights,
    };
}


// GEOGRAPHIC DISTANCE

function degreesToRadians(value: number): number {
    return value * Math.PI / 180;
}

function distanceNm(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
): number {

    const deltaLat =
        degreesToRadians(lat2 - lat1);

    const deltaLon =
        degreesToRadians(lon2 - lon1);

    const a =
        Math.sin(deltaLat / 2) ** 2 +
        Math.cos(degreesToRadians(lat1)) *
        Math.cos(degreesToRadians(lat2)) *
        Math.sin(deltaLon / 2) ** 2;

    return 2 * EARTH_RADIUS_NM *
        Math.asin(Math.sqrt(Math.min(1, a)));
}


// CONVERT BOUNDING BOX TO REGIONAL QUERY

export function toAdsblolRegion(
    bounds: TelemetryBoundingBox
) {

    const {
        minLatitude,
        maxLatitude,
        minLongitude,
        maxLongitude,
    } = bounds;

    if (
        ![
            minLatitude,
            maxLatitude,
            minLongitude,
            maxLongitude,
        ].every(Number.isFinite) ||

        minLatitude < -90 ||
        maxLatitude > 90 ||
        minLongitude < -180 ||
        maxLongitude > 180 ||

        minLatitude >= maxLatitude ||
        minLongitude >= maxLongitude ||

        maxLongitude - minLongitude > 180
    ) {

        throw new TelemetryProviderError({
            provider: "adsblol",
            code: "INVALID_REQUEST",
            message: "Invalid ADSB.lol bounding box",
        });
    }

    const latitude =
        (minLatitude + maxLatitude) / 2;

    const longitude =
        (minLongitude + maxLongitude) / 2;

    const corners = [
        [minLatitude, minLongitude],
        [minLatitude, maxLongitude],
        [maxLatitude, minLongitude],
        [maxLatitude, maxLongitude],
    ];

    const radius = Math.ceil(
        Math.max(
            ...corners.map(([lat, lon]) =>
                distanceNm(
                    latitude,
                    longitude,
                    lat,
                    lon
                )
            )
        )
    );

    if (radius > MAX_RADIUS_NM) {

        throw new TelemetryProviderError({
            provider: "adsblol",
            code: "UNSUPPORTED_OPERATION",
            message:
                "Requested region exceeds ADSB.lol's 250 NM radius",
        });
    }

    return {
        latitude,
        longitude,
        radius: Math.max(1, radius),
    };
}


// PROVIDER IMPLEMENTATION

export class AdsblolProvider
    implements TelemetryProvider {

    readonly id = "adsblol" as const;

    readonly capabilities = Object.freeze({

        supportsGlobalSnapshot: false,

        supportsRegionalSnapshot: true,

        supportsAircraftLookup: false,

    });

    constructor(
        private readonly config: Pick<
            AdsblolProviderConfig,
            "apiKey" | "requestTimeoutMs"
        >,

        private readonly fetcher:
            typeof fetch = fetch,

        private readonly clock:
            () => number = Date.now
    ) {}


    async fetchSnapshot(
        request?: TelemetryRequest
    ): Promise<TelemetrySnapshot> {

        // Public API is currently regional only.

        if (!request?.bounds) {

            throw new TelemetryProviderError({
                provider: this.id,
                code: "UNSUPPORTED_OPERATION",
                message:
                    "ADSB.lol requires regional bounds",
            });
        }

        const region =
            toAdsblolRegion(request.bounds);

        const timeoutSignal = AbortSignal.timeout(
            this.config.requestTimeoutMs
        );

        const signal = request.signal

            ? AbortSignal.any([
                request.signal,
                timeoutSignal,
            ])

            : timeoutSignal;

        const url =
            `${BASE_URL}/v2/point/` +
            `${region.latitude}/` +
            `${region.longitude}/` +
            `${region.radius}`;

        const headers = new Headers({
            Accept: "application/json",
        });

        // Authentication is optional.

        if (this.config.apiKey) {

            headers.set(
                "x-api-key",
                this.config.apiKey
            );
        }

        try {

            signal.throwIfAborted();

            let response: Response;

            try {

                response = await this.fetcher(url, {

                    method: "GET",

                    headers,

                    signal,

                    cache: "no-store",

                });

            } catch (error) {

                if (signal.aborted) {
                    throw signal.reason;
                }

                if (error instanceof TypeError) {

                    throw new TelemetryProviderError({
                        provider: this.id,
                        code: "NETWORK_ERROR",
                        message: "ADSB.lol network request failed",
                        cause: error,
                    });
                }

                throw error;
            }

            if (!response.ok) {

                const retryAfter =
                    response.headers.get("Retry-After");

                try {
                    await response.body?.cancel();
                } catch {
                    // Preserve the original HTTP failure.
                }

                throw createTelemetryHTTPError(
                    this.id,
                    response.status,
                    retryAfter
                );
            }

            let data: unknown;

            try {

                data = await response.json();

            } catch (error) {

                if (signal.aborted) {
                    throw signal.reason;
                }

                if (error instanceof SyntaxError) {

                    throw new TelemetryProviderError({
                        provider: this.id,
                        code: "INVALID_RESPONSE",
                        message: "ADSB.lol returned invalid JSON",
                        cause: error,
                    });
                }

                throw error;
            }

            signal.throwIfAborted();

            const snapshot = normalizeAdsblolResponse(
                data,
                this.clock() / 1000
            );

            // The API returns a circle.
            // Filter results back to the requested rectangle.

            const bounds = request.bounds;

            const flights = snapshot.flights.filter(
                flight =>
                    flight.latitude >= bounds.minLatitude &&
                    flight.latitude <= bounds.maxLatitude &&
                    flight.longitude >= bounds.minLongitude &&
                    flight.longitude <= bounds.maxLongitude
            );

            return {
                ...snapshot,
                flights,
            };

        } catch (error) {

            if (request.signal?.aborted) {

                throw new TelemetryProviderError({
                    provider: this.id,
                    code: "REQUEST_CANCELLED",
                    message: "ADSB.lol request cancelled",
                    cause: error,
                });
            }

            if (timeoutSignal.aborted) {

                throw new TelemetryProviderError({
                    provider: this.id,
                    code: "REQUEST_TIMEOUT",
                    message: "ADSB.lol request timed out",
                    cause: error,
                });
            }

            throw normalizeTelemetryError(
                this.id,
                error
            );
        }
    }
}