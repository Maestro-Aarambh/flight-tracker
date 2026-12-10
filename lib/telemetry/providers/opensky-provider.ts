import type {
    TelemetryProvider,
    TelemetryProviderCapabilities,
    TelemetryRequest,
    TelemetrySnapshot,
    TelemetryBoundingBox,
} from "../types";

import type {
    OpenSkyProviderConfig,
} from "../config";

import {
    TelemetryProviderError,
    classifyTelemetryHTTPStatus,
    normalizeTelemetryError,
} from "../errors";

import {
    isOpenSkyResponse,
    parseOpenSkyResponse,
} from "../../opensky-parser";

import {
    fetchOpenSkyStates,
    OpenSkyApiError,
    type BoundingBox,
} from "../../../server/services/opensky-client";


// PROVIDER CAPABILITIES

const OPENSKY_CAPABILITIES:
    TelemetryProviderCapabilities = Object.freeze({

        supportsGlobalSnapshot: true,

        supportsRegionalSnapshot: true,

        supportsAircraftLookup: false,

    });


// FETCH DEPENDENCY

type OpenSkyFetcher =
    typeof fetchOpenSkyStates;


// VALIDATE GEOGRAPHIC BOUNDING BOX

export function validateOpenSkyBounds(
    bounds: TelemetryBoundingBox
): void {

    const {
        minLatitude,
        maxLatitude,
        minLongitude,
        maxLongitude,
    } = bounds;

    const values = [
        minLatitude,
        maxLatitude,
        minLongitude,
        maxLongitude,
    ];

    if (
        !values.every(Number.isFinite) ||

        minLatitude < -90 ||

        maxLatitude > 90 ||

        minLongitude < -180 ||

        maxLongitude > 180 ||

        minLatitude >= maxLatitude ||

        minLongitude >= maxLongitude
    ) {

        throw new TelemetryProviderError({

            provider: "opensky",

            code: "INVALID_REQUEST",

            message:
                "Invalid OpenSky geographic bounding box",

        });
    }
}


// CONVERT COMMON BOUNDS TO OPENSKY FORMAT

export function toOpenSkyBounds(
    bounds: TelemetryBoundingBox
): BoundingBox {

    validateOpenSkyBounds(bounds);

    return {

        lamin: bounds.minLatitude,

        lomin: bounds.minLongitude,

        lamax: bounds.maxLatitude,

        lomax: bounds.maxLongitude,

    };
}


// CHECK REQUEST CANCELLATION

function ensureNotCancelled(
    signal?: AbortSignal
): void {

    if (signal?.aborted) {

        throw new TelemetryProviderError({

            provider: "opensky",

            code: "REQUEST_CANCELLED",

            message: "OpenSky request cancelled",

            cause: signal.reason,

        });
    }
}


// OPENSKY PROVIDER ADAPTER

export class OpenSkyProvider
    implements TelemetryProvider {

    readonly id = "opensky" as const;

    readonly capabilities =
        OPENSKY_CAPABILITIES;


    constructor(

        private readonly config: Pick<
            OpenSkyProviderConfig,
            "requestTimeoutMs"
        >,

        private readonly fetchStates:
            OpenSkyFetcher = fetchOpenSkyStates,

        private readonly clock:
            () => number = Date.now

    ) {}


    // FETCH NORMALIZED TELEMETRY

    async fetchSnapshot(
        request?: TelemetryRequest
    ): Promise<TelemetrySnapshot> {

        try {

            ensureNotCancelled(
                request?.signal
            );


            // NORMALIZE OPTIONAL BOUNDS

            const bounds = request?.bounds

                ? toOpenSkyBounds(request.bounds)

                : undefined;


            // FETCH REAL PROVIDER DATA

            const response = await this.fetchStates(

                bounds,

                {
                    requestTimeoutMs:
                        this.config.requestTimeoutMs,

                    signal: request?.signal,
                }

            );


            // RECORD LOCAL RESPONSE TIME
            //
            // All telemetry timestamps use seconds.

            const receivedAt =
                this.clock() / 1000;


            ensureNotCancelled(
                request?.signal
            );


            // VALIDATE PROVIDER RESPONSE

            if (!isOpenSkyResponse(response)) {

                throw new TelemetryProviderError({

                    provider: this.id,

                    code: "INVALID_RESPONSE",

                    message:
                        "Invalid OpenSky telemetry response",

                });
            }


            // NORMALIZE AIRCRAFT

            const snapshot =
                parseOpenSkyResponse(response);


            // RETURN PROVIDER-INDEPENDENT SNAPSHOT

            return {

                provider: this.id,

                snapshotTime:
                    snapshot.snapshotTime,

                receivedAt,

                flights:
                    snapshot.flights,

            };


        } catch (error) {

            ensureNotCancelled(
                request?.signal
            );


            // CONVERT LEGACY OPENSKY HTTP ERRORS

            if (error instanceof OpenSkyApiError) {

                const retryAfterMs =

                    error.retryAfterSeconds === null

                        ? undefined

                        : error.retryAfterSeconds *
                            1000;


                throw new TelemetryProviderError({

                    provider: this.id,

                    code:
                        classifyTelemetryHTTPStatus(
                            error.status
                        ),

                    message:
                        `OpenSky request failed with HTTP ${error.status}`,

                    statusCode: error.status,

                    retryAfterMs:

                        retryAfterMs !== undefined &&
                        Number.isSafeInteger(retryAfterMs) &&
                        retryAfterMs >= 0

                            ? retryAfterMs

                            : undefined,

                    cause: error,

                });
            }


            // NORMALIZE OTHER ERRORS

            throw normalizeTelemetryError(
                this.id,
                error
            );
        }
    }
}