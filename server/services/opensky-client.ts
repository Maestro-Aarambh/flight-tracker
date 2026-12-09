import type {
    OpenSkyResponse,
} from "../../lib/opensky-parser";

import {
    getOpenSkyAccessToken,
    invalidateOpenSkyAccessToken,
} from "./opensky-auth";


// CONFIGURATION

const OPENSKY_BASE_URL =
    "https://opensky-network.org/api/states/all";

const REQUEST_TIMEOUT_MS = 30_000;


// GEOGRAPHIC BOUNDING BOX

export interface BoundingBox {

    lamin: number;

    lomin: number;

    lamax: number;

    lomax: number;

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

    const standardHeader = response.headers.get(
        "Retry-After"
    );


    // OPENSKY SPECIFIC RATE LIMIT HEADER

    if (customHeader !== null) {

        const seconds = Number(customHeader);

        if (
            Number.isFinite(seconds) &&
            seconds >= 0
        ) {

            return Math.ceil(seconds);

        }

    }


    // STANDARD HTTP RETRY HEADER

    if (standardHeader !== null) {

        const seconds = Number(standardHeader);

        if (
            Number.isFinite(seconds) &&
            seconds >= 0
        ) {

            return Math.ceil(seconds);

        }


        // HANDLE HTTP DATE FORMAT

        const retryDate = Date.parse(
            standardHeader
        );

        if (Number.isFinite(retryDate)) {

            return Math.max(

                0,

                Math.ceil(
                    (retryDate - Date.now()) / 1000
                )

            );

        }

    }


    return null;

}


// AUTHENTICATED REQUEST

async function requestStates(

    url: string,

    token: string

): Promise<Response> {

    return fetch(url, {

        method: "GET",

        headers: {

            Authorization: `Bearer ${token}`,

            Accept: "application/json",

        },

        cache: "no-store",

        signal: AbortSignal.timeout(
            REQUEST_TIMEOUT_MS
        ),

    });

}


// FETCH AIRCRAFT STATES

export async function fetchOpenSkyStates(

    bounds?: BoundingBox

): Promise<OpenSkyResponse> {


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


    // LOG INGESTION MODE

    console.log(

        bounds

            ? "OpenSky ingestion mode: REGIONAL"

            : "OpenSky ingestion mode: WORLDWIDE"

    );


    // GET ACCESS TOKEN

    let token =
        await getOpenSkyAccessToken();


    // FETCH AIRCRAFT

    let response =
        await requestStates(url, token);


    // HANDLE REJECTED TOKEN

    if (response.status === 401) {

        console.warn(
            "OpenSky token rejected. Renewing token..."
        );


        await response.body?.cancel();


        invalidateOpenSkyAccessToken(token);


        token =
            await getOpenSkyAccessToken();


        response =
            await requestStates(url, token);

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


        await response.body?.cancel();


        throw new OpenSkyApiError(

            response.status,

            retryAfterSeconds

        );

    }


    // PARSE RESPONSE

    const data =
        await response.json() as OpenSkyResponse;


    // VALIDATE TOP-LEVEL RESPONSE

    if (

        !data ||

        typeof data.time !== "number" ||

        !Number.isFinite(data.time) ||

        (

            data.states !== null &&

            !Array.isArray(data.states)

        )

    ) {

        throw new Error(
            "Invalid OpenSky API response"
        );

    }


    // LOG RAW AIRCRAFT COUNT

    console.log(

        `OpenSky raw aircraft count: ${data.states?.length ?? 0
        }`

    );


    return data;

}