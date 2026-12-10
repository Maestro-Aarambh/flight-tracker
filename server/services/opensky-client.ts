import {
    isOpenSkyResponse,
    type OpenSkyResponse,
} from "../../lib/opensky-parser";

import {
    TelemetryProviderError,
    parseRetryAfterMs,
} from "../../lib/telemetry/errors";

import {
    getOpenSkyAccessToken,
    invalidateOpenSkyAccessToken,
} from "./opensky-auth";


// CONFIGURATION

const OPENSKY_BASE_URL =
    "https://opensky-network.org/api/states/all";

const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;


// GEOGRAPHIC BOUNDING BOX

export interface BoundingBox {
    lamin: number;
    lomin: number;
    lamax: number;
    lomax: number;
}


// OPTIONAL REQUEST CONFIGURATION

export interface OpenSkyRequestOptions {
    readonly requestTimeoutMs?: number;
    readonly signal?: AbortSignal;

    // Executed before every aircraft states HTTP request.
    // Used by the ingestion worker for quota enforcement.

    readonly beforeRequest?: () => Promise<void>;
}


// CUSTOM API ERROR

export class OpenSkyApiError extends Error {

    constructor(
        public readonly status: number,
        public readonly retryAfterSeconds: number | null
    ) {
        super(`OpenSky API error: ${status}`);

        this.name = "OpenSkyApiError";
    }
}


// RATE LIMIT HEADER PARSER

function getRetryAfterSeconds(
    response: Response
): number | null {

    const customHeader = response.headers.get(
        "X-Rate-Limit-Retry-After-Seconds"
    );

    if (
        customHeader !== null &&
        customHeader.trim() !== ""
    ) {

        const seconds = Math.ceil(
            Number(customHeader)
        );

        if (
            Number.isSafeInteger(seconds) &&
            seconds >= 0 &&
            Number.isSafeInteger(seconds * 1000)
        ) {
            return seconds;
        }
    }

    const standardHeader = response.headers.get(
        "Retry-After"
    );

    const retryAfterMs =
        parseRetryAfterMs(standardHeader);

    return retryAfterMs === undefined
        ? null
        : Math.ceil(retryAfterMs / 1000);
}


// SAFELY RELEASE RESPONSE BODY

async function releaseResponse(
    response: Response
): Promise<void> {

    try {
        await response.body?.cancel();
    } catch {
        // Cleanup failures must not hide API errors.
    }
}


// AUTHENTICATED HTTP REQUEST

async function requestStates(
    url: string,
    token: string,
    signal: AbortSignal,
    beforeRequest?: () => Promise<void>
): Promise<Response> {

    // Do not reserve credits for an already cancelled request.

    signal.throwIfAborted();


    // RESERVE REQUEST BUDGET
    //
    // If the budget is exhausted, this callback throws
    // and the HTTP request is never executed.

    await beforeRequest?.();


    // CHECK CANCELLATION AFTER BUDGET RESERVATION

    signal.throwIfAborted();


    // EXECUTE HTTP REQUEST

    try {

        return await fetch(url, {

            method: "GET",

            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json",
            },

            cache: "no-store",

            signal,

        });

    } catch (error) {

        // Cancellation is classified by the caller.

        if (signal.aborted) {
            throw signal.reason;
        }


        // NORMALIZE NETWORK FAILURES

        if (error instanceof TypeError) {

            throw new TelemetryProviderError({

                provider: "opensky",

                code: "NETWORK_ERROR",

                message: "OpenSky network request failed",

                cause: error,

            });
        }

        throw error;
    }
}


// FETCH AIRCRAFT STATES

export async function fetchOpenSkyStates(
    bounds?: BoundingBox,
    options: OpenSkyRequestOptions = {}
): Promise<OpenSkyResponse> {

    const timeoutMs =
        options.requestTimeoutMs ??
        DEFAULT_REQUEST_TIMEOUT_MS;


    // VALIDATE TIMEOUT

    if (
        !Number.isSafeInteger(timeoutMs) ||
        timeoutMs < 1000 ||
        timeoutMs > 120_000
    ) {

        throw new TelemetryProviderError({

            provider: "opensky",

            code: "INVALID_REQUEST",

            message: "Invalid OpenSky request timeout",

        });
    }


    // COMBINE TIMEOUT AND EXTERNAL CANCELLATION

    const timeoutSignal =
        AbortSignal.timeout(timeoutMs);

    const signal = options.signal

        ? AbortSignal.any([
            options.signal,
            timeoutSignal,
        ])

        : timeoutSignal;


    // BUILD REQUEST PARAMETERS

    const params = new URLSearchParams();


    // OPTIONAL REGIONAL BOUNDING BOX

    if (bounds) {

        params.set(
            "lamin",
            String(bounds.lamin)
        );

        params.set(
            "lomin",
            String(bounds.lomin)
        );

        params.set(
            "lamax",
            String(bounds.lamax)
        );

        params.set(
            "lomax",
            String(bounds.lomax)
        );
    }


    // CONSTRUCT REQUEST URL

    const queryString = params.toString();

    const url = queryString

        ? `${OPENSKY_BASE_URL}?${queryString}`

        : OPENSKY_BASE_URL;


    try {

        // CHECK CANCELLATION BEFORE AUTHENTICATION

        signal.throwIfAborted();


        // LOG INGESTION MODE

        console.log(

            bounds

                ? "OpenSky ingestion mode: REGIONAL"

                : "OpenSky ingestion mode: WORLDWIDE"

        );


        // GET ACCESS TOKEN

        let token =
            await getOpenSkyAccessToken();

        signal.throwIfAborted();


        // FIRST HTTP REQUEST
        //
        // The beforeRequest callback reserves credits
        // before the actual network request.

        let response = await requestStates(

            url,

            token,

            signal,

            options.beforeRequest

        );


        // HANDLE REJECTED TOKEN

        if (response.status === 401) {

            console.warn(
                "OpenSky token rejected. Renewing token..."
            );


            await releaseResponse(response);

            signal.throwIfAborted();


            // INVALIDATE EXPIRED OR REJECTED TOKEN

            invalidateOpenSkyAccessToken(token);


            // OBTAIN NEW TOKEN

            token =
                await getOpenSkyAccessToken();

            signal.throwIfAborted();


            // RETRY HTTP REQUEST
            //
            // The callback runs again because this is
            // another actual HTTP request.

            response = await requestStates(

                url,

                token,

                signal,

                options.beforeRequest

            );
        }


        // READ REMAINING API CREDITS

        const remainingCredits =
            response.headers.get(
                "X-Rate-Limit-Remaining"
            );

        if (remainingCredits !== null) {

            console.log(
                `OpenSky remaining credits: ${remainingCredits}`
            );
        }


        // HANDLE API ERRORS

        if (!response.ok) {

            const retryAfterSeconds =
                getRetryAfterSeconds(response);


            await releaseResponse(response);


            throw new OpenSkyApiError(

                response.status,

                retryAfterSeconds

            );
        }


        // PARSE RESPONSE JSON

        let data: unknown;

        try {

            data = await response.json();

        } catch (error) {

            if (signal.aborted) {
                throw signal.reason;
            }

            if (error instanceof SyntaxError) {

                throw new TelemetryProviderError({

                    provider: "opensky",

                    code: "INVALID_RESPONSE",

                    message:
                        "OpenSky returned invalid JSON",

                    cause: error,

                });
            }

            throw error;
        }


        // VALIDATE TOP-LEVEL RESPONSE

        if (!isOpenSkyResponse(data)) {

            throw new TelemetryProviderError({

                provider: "opensky",

                code: "INVALID_RESPONSE",

                message:
                    "Invalid OpenSky API response structure",

            });
        }


        // FINAL CANCELLATION CHECK

        signal.throwIfAborted();


        // LOG RAW AIRCRAFT COUNT

        console.log(
            `OpenSky raw aircraft count: ${data.states?.length ?? 0}`
        );


        return data;


    } catch (error) {

        // EXTERNAL CANCELLATION

        if (options.signal?.aborted) {

            throw new TelemetryProviderError({

                provider: "opensky",

                code: "REQUEST_CANCELLED",

                message: "OpenSky request cancelled",

                cause: error,

            });
        }


        // REQUEST TIMEOUT

        if (timeoutSignal.aborted) {

            throw new TelemetryProviderError({

                provider: "opensky",

                code: "REQUEST_TIMEOUT",

                message: "OpenSky request timed out",

                cause: error,

            });
        }

        throw error;
    }
}