import {
    NextRequest,
    NextResponse,
} from "next/server";

import { z } from "zod";

import type {
    AircraftDetails,
    AircraftMetadata,
    AircraftPhoto,
    FlightAirport,
    FlightRouteDetails,
} from "@/lib/aircraft-details";


// =============================================
// CONFIGURATION
// =============================================

const ADSBDB_URL = "https://api.adsbdb.com/v0";

const REQUEST_TIMEOUT_MS = 8000;


// =============================================
// AIRCRAFT RESPONSE SCHEMA
// =============================================

const AircraftResponseSchema = z.object({
    response: z.object({
        aircraft: z.object({

            type: z.string(),

            icao_type: z.string(),

            manufacturer: z.string(),

            registration: z.string(),

            registered_owner: z.string(),

            registered_owner_country_name: z.string(),

            url_photo: z.string().nullish(),

            url_photo_thumbnail: z.string().nullish(),

        }),
    }),
});


// =============================================
// AIRPORT RESPONSE SCHEMA
// =============================================

const AirportSchema = z.object({

    name: z.string(),

    iata_code: z.string().nullable(),

    icao_code: z.string(),

    municipality: z.string(),

    country_name: z.string(),

    latitude: z.number().min(-90).max(90),

    longitude: z.number().min(-180).max(180),

});


// =============================================
// ROUTE RESPONSE SCHEMA
// =============================================

const RouteResponseSchema = z.object({
    response: z.object({
        flightroute: z.object({

            callsign: z.string(),

            airline: z.object({
                name: z.string(),
            }).nullable(),

            origin: AirportSchema,

            destination: AirportSchema,

        }),
    }),
});


// =============================================
// FETCH RESULT
// =============================================

type LookupStatus =
    | "success"
    | "not-found"
    | "error"
    | "skipped";


interface FetchResult {

    status: LookupStatus;

    data: unknown;

    error: string | null;

}


interface AircraftLookupResult {

    aircraft: AircraftMetadata | null;

    photo: AircraftPhoto | null;

    status: LookupStatus;

    error: string | null;

}


interface RouteLookupResult {

    route: FlightRouteDetails | null;

    status: LookupStatus;

    error: string | null;

}


// =============================================
// FETCH HELPER
// =============================================

async function fetchJSON(
    url: string
): Promise<FetchResult> {

    const startedAt = Date.now();

    try {

        console.info(
            "[ADSBDB] Request:",
            url
        );


        const response = await fetch(url, {

            signal: AbortSignal.timeout(
                REQUEST_TIMEOUT_MS
            ),

            cache: "no-store",

            // Restore the original request headers.

            headers: {
                Accept: "application/json",
            },

        });


        const duration =
            Date.now() - startedAt;


        console.info(
            "[ADSBDB] Response:",
            {
                url,
                status: response.status,
                durationMs: duration,
            }
        );


        // AIRCRAFT OR ROUTE DOES NOT EXIST

        if (response.status === 404) {

            return {
                status: "not-found",
                data: null,
                error: null,
            };

        }


        // UPSTREAM HTTP ERROR

        if (!response.ok) {

            const body = await response.text();

            console.warn(
                "[ADSBDB] HTTP request failed:",
                {
                    url,
                    status: response.status,
                    body: body.slice(0, 500),
                    retryAfter:
                        response.headers.get("retry-after"),
                }
            );

            return {

                status: "error",

                data: null,

                error:
                    `ADSBDB returned HTTP ${response.status}`,

            };

        }


        // PARSE SUCCESSFUL RESPONSE

        const data: unknown =
            await response.json();


        return {

            status: "success",

            data,

            error: null,

        };


    } catch (error) {


        const message =

            error instanceof Error

                ? error.message

                : "Unknown network error";


        console.error(
            "[ADSBDB] Request failed:",
            {
                url,
                durationMs: Date.now() - startedAt,
                error,
            }
        );


        return {

            status: "error",

            data: null,

            error: message,

        };

    }

}


// =============================================
// PHOTO URL VALIDATION
// =============================================

function isAirportDataURL(
    value: string
): boolean {

    try {

        const url = new URL(value);

        const hostname =
            url.hostname.toLowerCase();


        return (

            url.protocol === "https:" &&

            !url.username &&

            !url.password &&

            (

                hostname === "airport-data.com" ||

                hostname.endsWith(".airport-data.com")

            )

        );


    } catch {

        return false;

    }

}


// =============================================
// NORMALIZE AIRCRAFT PHOTOGRAPH
// =============================================

function normalizeAircraftPhoto(

    thumbnailURL: string | null | undefined,

    fullPhotoURL: string | null | undefined

): AircraftPhoto | null {


    const validThumbnail =

        thumbnailURL &&
        isAirportDataURL(thumbnailURL)

            ? thumbnailURL

            : null;


    const validFullPhoto =

        fullPhotoURL &&
        isAirportDataURL(fullPhotoURL)

            ? fullPhotoURL

            : null;


    // Prefer thumbnail to reduce bandwidth.

    const imageURL =
        validThumbnail ?? validFullPhoto;


    if (!imageURL) {

        return null;

    }


    // Use a provider-supplied URL instead of
    // constructing an unverified photo page URL.

    const sourceURL =
        validFullPhoto ?? imageURL;


    console.info(
        "[Aircraft Photo] Available:",
        imageURL
    );


    return {

        url: imageURL,

        photographer: null,

        sourceUrl: sourceURL,

        provider: "airport-data",

    };

}


// =============================================
// AIRCRAFT METADATA AND PHOTO LOOKUP
// =============================================

async function getAircraftDetails(

    icao24: string

): Promise<AircraftLookupResult> {


    const result = await fetchJSON(

        `${ADSBDB_URL}/aircraft/${encodeURIComponent(icao24)}`

    );


    // HANDLE UPSTREAM FAILURE OR MISSING RECORD

    if (result.status !== "success") {

        return {

            aircraft: null,

            photo: null,

            status: result.status,

            error: result.error,

        };

    }


    // VALIDATE RESPONSE STRUCTURE

    const parsed =
        AircraftResponseSchema.safeParse(
            result.data
        );


    if (!parsed.success) {

        console.warn(
            "[Aircraft Metadata] Schema validation failed:",
            {
                icao24,
                issues: parsed.error.issues,
            }
        );


        return {

            aircraft: null,

            photo: null,

            status: "error",

            error:
                "Unexpected ADSBDB aircraft response",

        };

    }


    const aircraft =
        parsed.data.response.aircraft;


    // NORMALIZE METADATA

    const metadata: AircraftMetadata = {

        type: aircraft.type,

        icaoType: aircraft.icao_type,

        manufacturer: aircraft.manufacturer,

        registration: aircraft.registration,

        registeredOwner:
            aircraft.registered_owner,

        registeredOwnerCountry:
            aircraft.registered_owner_country_name,

    };


    // NORMALIZE PHOTOGRAPH

    const photo = normalizeAircraftPhoto(

        aircraft.url_photo_thumbnail,

        aircraft.url_photo

    );


    console.info(
        "[Aircraft Metadata] Found:",
        {
            icao24,
            registration: metadata.registration,
            manufacturer: metadata.manufacturer,
            type: metadata.type,
            photographFound: photo !== null,
        }
    );


    return {

        aircraft: metadata,

        photo,

        status: "success",

        error: null,

    };

}


// =============================================
// AIRPORT NORMALIZATION
// =============================================

function normalizeAirport(

    airport: z.infer<typeof AirportSchema>

): FlightAirport {

    return {

        name: airport.name,

        iataCode:
            airport.iata_code || airport.icao_code,

        icaoCode: airport.icao_code,

        municipality: airport.municipality,

        country: airport.country_name,

        latitude: airport.latitude,

        longitude: airport.longitude,

    };

}


// =============================================
// FLIGHT ROUTE LOOKUP
// =============================================

async function getFlightRoute(

    callsign: string

): Promise<RouteLookupResult> {


    // Some aircraft do not broadcast a callsign.

    if (!callsign) {

        return {

            route: null,

            status: "skipped",

            error: null,

        };

    }


    const result = await fetchJSON(

        `${ADSBDB_URL}/callsign/${encodeURIComponent(callsign)}`

    );


    // HANDLE UPSTREAM FAILURE OR MISSING ROUTE

    if (result.status !== "success") {

        return {

            route: null,

            status: result.status,

            error: result.error,

        };

    }


    // VALIDATE RESPONSE STRUCTURE

    const parsed =
        RouteResponseSchema.safeParse(
            result.data
        );


    if (!parsed.success) {

        console.warn(
            "[Flight Route] Schema validation failed:",
            {
                callsign,
                issues: parsed.error.issues,
            }
        );


        return {

            route: null,

            status: "error",

            error:
                "Unexpected ADSBDB route response",

        };

    }


    const route =
        parsed.data.response.flightroute;


    // NORMALIZE FLIGHT ROUTE

    const normalizedRoute: FlightRouteDetails = {

        callsign: route.callsign,

        airline:
            route.airline?.name ?? "Unknown",

        origin:
            normalizeAirport(route.origin),

        destination:
            normalizeAirport(route.destination),

    };


    console.info(
        "[Flight Route] Found:",
        {
            callsign,
            origin: normalizedRoute.origin.iataCode,
            destination:
                normalizedRoute.destination.iataCode,
        }
    );


    return {

        route: normalizedRoute,

        status: "success",

        error: null,

    };

}


// =============================================
// AIRCRAFT DETAILS API
// =============================================

export async function GET(
    request: NextRequest
) {


    const params =
        request.nextUrl.searchParams;


    const icao24 = (

        params.get("icao24") ?? ""

    ).trim().toUpperCase();


    const callsign = (

        params.get("callsign") ?? ""

    ).trim().toUpperCase();


// =============================================
// VALIDATE ICAO24
// =============================================

    if (!/^[0-9A-F]{6}$/.test(icao24)) {

        return NextResponse.json(

            {

                success: false,

                error: "Invalid ICAO24 identifier",

            },

            {

                status: 400,

            }

        );

    }


// =============================================
// VALIDATE CALLSIGN
// =============================================

    if (

        callsign &&

        !/^[A-Z0-9]{1,8}$/.test(callsign)

    ) {

        return NextResponse.json(

            {

                success: false,

                error: "Invalid aircraft callsign",

            },

            {

                status: 400,

            }

        );

    }


// =============================================
// FETCH BOTH ENDPOINTS CONCURRENTLY
// =============================================

    const [aircraftResult, routeResult] =

        await Promise.all([

            getAircraftDetails(icao24),

            getFlightRoute(callsign),

        ]);


// =============================================
// NORMALIZED RESPONSE
// =============================================

    const details: AircraftDetails = {

        icao24,

        aircraft: aircraftResult.aircraft,

        photo: aircraftResult.photo,

        route: routeResult.route,

    };


// =============================================
// LOOKUP DIAGNOSTICS
// =============================================

    const diagnostics = {

        aircraft: {

            status: aircraftResult.status,

            error: aircraftResult.error,

        },

        route: {

            status: routeResult.status,

            error: routeResult.error,

        },

    };


// =============================================
// LOG FINAL RESULT
// =============================================

    console.info(
        "[Aircraft Details] Lookup completed:",
        {

            icao24,

            callsign,

            registration:
                details.aircraft?.registration ?? null,

            metadataFound:
                details.aircraft !== null,

            photographFound:
                details.photo !== null,

            routeFound:
                details.route !== null,

            diagnostics,

        }
    );


// =============================================
// HANDLE COMPLETE UPSTREAM FAILURE
// =============================================

    const allRequestsFailed =

        aircraftResult.status === "error" &&

        (

            routeResult.status === "error" ||

            routeResult.status === "skipped"

        );


    if (allRequestsFailed) {

        return NextResponse.json(

            {

                success: false,

                error:
                    "Aircraft information provider unavailable",

                data: details,

                diagnostics,

            },

            {

                status: 502,

                headers: {
                    "Cache-Control": "no-store",
                },

            }

        );

    }


// =============================================
// RETURN COMPLETE OR PARTIAL RESULT
// =============================================

    return NextResponse.json(

        {

            success: true,

            data: details,

            diagnostics,

        },

        {

            headers: {
                "Cache-Control": "no-store",
            },

        }

    );

}