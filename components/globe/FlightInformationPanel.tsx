"use client";

import {
    useEffect,
    useState,
    type ReactNode,
} from "react";

import type { Flight } from "@/lib/flight";

import type {
    AircraftDetails,
    AircraftPhoto,
    FlightRouteDetails,
} from "@/lib/aircraft-details";


// ==========================================
// TYPES
// ==========================================

interface FlightInformationPanelProps {
    flight: Flight;
    details: AircraftDetails | null;
    detailsLoading: boolean;
    detailsError: string | null;
    onClose: () => void;
    isFollowing: boolean;
    onToggleFollowing: () => void;
}

type PanelTab =
    | "overview"
    | "aircraft"
    | "technical";

type IconName =
    | "plane"
    | "close"
    | "follow"
    | "altitude"
    | "speed"
    | "compass"
    | "vertical"
    | "clock"
    | "image"
    | "external"
    | "location"
    | "radio"
    | "info"
    | "chevron-up"
    | "chevron-down";


// ==========================================
// SVG ICON SYSTEM
// ==========================================

function Icon({
    name,
    className = "h-5 w-5",
}: {
    name: IconName;
    className?: string;
}) {

    const paths: Record<IconName, ReactNode> = {

        plane: (
            <path
                fill="currentColor"
                stroke="none"
                d="
                    M12 2
                    c1 0 1.5 1 1.5 2.5
                    V9 L22 14 V16
                    L13.5 13.5 V19
                    L17 21 V22 L12 21
                    L7 22 V21 L10.5 19
                    V13.5 L2 16 V14
                    L10.5 9 V4.5
                    C10.5 3 11 2 12 2
                "
            />
        ),

        close: (
            <path d="m6 6 12 12M18 6 6 18" />
        ),

        follow: (
            <>
                <circle cx="12" cy="12" r="7" />
                <circle cx="12" cy="12" r="2" />

                <path d="
                    M12 2v5
                    m0 10v5
                    M2 12h5
                    m10 0h5
                " />
            </>
        ),

        altitude: (
            <>
                <path d="M12 19V4m-5 5 5-5 5 5" />
                <path d="M4 21h16" />
            </>
        ),

        speed: (
            <>
                <path d="
                    M4.9 19
                    a10 10 0 1 1 14.2 0
                    Z
                " />

                <path d="m12 14 4-5" />

                <circle cx="12" cy="14" r="1" />
            </>
        ),

        compass: (
            <>
                <circle cx="12" cy="12" r="9" />

                <path d="m16 8-3 5-5 3 3-5Z" />
            </>
        ),

        vertical: (
            <>
                <path d="M8 3v18m-4-14 4-4 4 4" />

                <path d="
                    M16 21V3
                    m-4 14 4 4 4-4
                " />
            </>
        ),

        clock: (
            <>
                <circle cx="12" cy="12" r="9" />

                <path d="M12 7v5l3 2" />
            </>
        ),

        image: (
            <>
                <rect
                    x="3"
                    y="3"
                    width="18"
                    height="18"
                    rx="2"
                />

                <circle cx="8.5" cy="8.5" r="1.5" />

                <path d="m21 15-5-5L5 21" />
            </>
        ),

        external: (
            <>
                <path d="M13 5h6v6M19 5l-9 9" />

                <path d="M19 13v6H5V5h6" />
            </>
        ),

        location: (
            <>
                <path d="
                    M20 10
                    c0 6-8 11-8 11
                    S4 16 4 10
                    a8 8 0 1 1 16 0
                " />

                <circle cx="12" cy="10" r="2.5" />
            </>
        ),

        radio: (
            <>
                <circle cx="12" cy="12" r="2" />

                <path d="
                    M8 8a5.7 5.7 0 0 0 0 8
                    M16 8a5.7 5.7 0 0 1 0 8
                    M4.5 4.5a10.6 10.6 0 0 0 0 15
                    M19.5 4.5a10.6 10.6 0 0 1 0 15
                " />
            </>
        ),

        info: (
            <>
                <circle cx="12" cy="12" r="9" />

                <path d="M12 11v6m0-10v.5" />
            </>
        ),

        "chevron-up": (
            <path d="m6 15 6-6 6 6" />
        ),

        "chevron-down": (
            <path d="m6 9 6 6 6-6" />
        ),

    };

    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
            aria-hidden="true"
        >
            {paths[name]}
        </svg>
    );

}


// ==========================================
// FORMAT MEASUREMENTS
// ==========================================

function formatNumber(
    value: number | null,
    multiplier = 1,
    decimals = 0,
): string {

    if (
        value === null ||
        !Number.isFinite(value)
    ) {
        return "—";
    }

    return (value * multiplier).toLocaleString(
        "en-US",
        {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
        }
    );

}


function formatMeasurement(
    value: number | null,
    multiplier: number,
    unit: string,
    decimals = 0,
): string {

    const formatted = formatNumber(
        value,
        multiplier,
        decimals
    );

    if (formatted === "—") {
        return formatted;
    }

    return unit === "°"
        ? `${formatted}°`
        : `${formatted} ${unit}`;

}


// ==========================================
// DISTANCE TO REPORTED DESTINATION
// ==========================================

function getDestinationDistance(
    flight: Flight,
    route: FlightRouteDetails,
): number | null {

    const latitude = flight.latitude;

    const longitude = flight.longitude;

    const destinationLatitude =
        route.destination.latitude;

    const destinationLongitude =
        route.destination.longitude;

    if (
        ![
            latitude,
            longitude,
            destinationLatitude,
            destinationLongitude,
        ].every(Number.isFinite)
    ) {
        return null;
    }

    if (
        Math.abs(latitude) > 90 ||
        Math.abs(destinationLatitude) > 90 ||
        Math.abs(longitude) > 180 ||
        Math.abs(destinationLongitude) > 180
    ) {
        return null;
    }

    const radians = Math.PI / 180;

    const lat1 = latitude * radians;

    const lat2 = destinationLatitude * radians;

    const deltaLat = lat2 - lat1;

    const deltaLon =
        (destinationLongitude - longitude) *
        radians;

    const a =
        Math.sin(deltaLat / 2) ** 2 +

        Math.cos(lat1) *
        Math.cos(lat2) *
        Math.sin(deltaLon / 2) ** 2;

    return (
        2 *
        6371 *
        Math.asin(
            Math.sqrt(
                Math.min(1, Math.max(0, a))
            )
        )
    );

}


// ==========================================
// MAP ATTRIBUTION
// ==========================================

function MobileMapAttribution() {

    if (!process.env.NEXT_PUBLIC_CARTO_API_KEY) {
        return null;
    }

    return (
        <div
            className="
                shrink-0 bg-slate-50
                px-3 pt-0.5
                pb-[max(0.5rem,env(safe-area-inset-bottom))]
                text-center text-[9px]
                leading-relaxed text-slate-500
                sm:hidden
            "
        >

            ©{" "}

            <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
            >
                OpenStreetMap contributors
            </a>

            {" · © "}

            <a
                href="https://carto.com/attribution/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
            >
                CARTO
            </a>

        </div>
    );

}


// ==========================================
// AIRCRAFT PHOTOGRAPH
// ==========================================

function AircraftPhotograph({
    photo,
    loading,
}: {
    photo: AircraftPhoto | null;
    loading: boolean;
}) {

    const [failed, setFailed] = useState(false);

    const providerName =
        photo?.provider === "airport-data"
            ? "Airport-Data.com"
            : "Planespotters.net";

    return (

        <figure className="w-[112px] shrink-0">

            <div
                className="
                    relative aspect-[4/3]
                    overflow-hidden rounded-md
                    border border-slate-200
                    bg-slate-100
                "
            >

                {loading ? (

                    <div
                        className="
                            flex h-full flex-col
                            items-center justify-center
                            gap-2 text-slate-500
                        "
                    >

                        <span
                            className="
                                h-4 w-4 animate-spin
                                rounded-full border-2
                                border-blue-100
                                border-t-blue-700
                            "
                        />

                        <span className="text-[9px]">
                            Loading photo
                        </span>

                    </div>

                ) : photo && !failed ? (

                    <a
                        href={photo.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="View aircraft photograph"
                        className="block h-full"
                    >

                        {/* eslint-disable-next-line @next/next/no-img-element */}

                        <img
                            src={photo.url}
                            alt="Selected aircraft"
                            referrerPolicy="no-referrer"
                            onError={() => setFailed(true)}
                            className="
                                h-full w-full
                                object-contain
                            "
                        />

                    </a>

                ) : (

                    <div
                        className="
                            flex h-full flex-col
                            items-center justify-center
                            gap-1.5 text-slate-400
                        "
                    >

                        <Icon
                            name="image"
                            className="h-6 w-6"
                        />

                        <span className="text-[9px] text-slate-500">
                            No photograph
                        </span>

                    </div>

                )}

            </div>


            {/* PHOTOGRAPH ATTRIBUTION */}

            {photo && !failed && !loading && (

                <figcaption
                    className="
                        mt-1 text-[9px]
                        leading-tight text-slate-500
                    "
                >

                    {photo.photographer && (

                        <p className="break-words">
                            © {photo.photographer}
                        </p>

                    )}

                    <a
                        href={photo.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={providerName}
                        className="
                            flex items-center gap-1
                            hover:text-blue-800
                            hover:underline
                        "
                    >

                        <span className="truncate">
                            {providerName}
                        </span>

                        <Icon
                            name="external"
                            className="h-2.5 w-2.5 shrink-0"
                        />

                    </a>

                </figcaption>

            )}

        </figure>

    );

}


// ==========================================
// TELEMETRY TILE
// ==========================================

function TelemetryTile({
    icon,
    label,
    value,
    unit,
}: {
    icon: IconName;
    label: string;
    value: string;
    unit: string;
}) {

    return (

        <div
            title={label}
            className="
                flex min-w-0
                items-center gap-2.5
                rounded-md
                border border-slate-200
                bg-slate-50
                px-2.5 py-2.5
            "
        >

            <span className="shrink-0 text-slate-500">

                <Icon
                    name={icon}
                    className="h-5 w-5"
                />

            </span>

            <div className="min-w-0 flex-1">

                <p
                    className="
                        text-[10px]
                        leading-tight text-slate-600
                    "
                >
                    {label}
                </p>

                <div
                    className="
                        mt-0.5 flex flex-wrap
                        items-baseline gap-x-1
                    "
                >

                    <span
                        className="
                            text-base font-semibold
                            leading-tight tracking-tight
                            tabular-nums text-slate-800
                        "
                    >
                        {value}
                    </span>

                    {value !== "—" && (

                        <span
                            className="
                                text-[10px]
                                text-slate-500
                            "
                        >
                            {unit}
                        </span>

                    )}

                </div>

            </div>

        </div>

    );

}


// ==========================================
// DETAIL ROW
// ==========================================

function DetailRow({
    label,
    value,
}: {
    label: string;
    value: string;
}) {

    return (

        <div
            className="
                flex items-start
                justify-between gap-3
                border-b border-slate-100
                py-2 text-xs
                last:border-b-0
            "
        >

            <dt className="shrink-0 text-slate-500">
                {label}
            </dt>

            <dd
                className="
                    min-w-0 break-words
                    text-right font-medium
                    tabular-nums text-slate-800
                "
            >
                {value || "—"}
            </dd>

        </div>

    );

}


// ==========================================
// FULL ROUTE CARD
// ==========================================

function RouteCard({
    flight,
    route,
    loading,
}: {
    flight: Flight;
    route: FlightRouteDetails | null;
    loading: boolean;
}) {

    if (loading) {

        return (
            <div
                className="
                    flex items-center gap-2
                    rounded-md
                    border border-slate-200
                    bg-slate-50
                    p-3 text-xs text-slate-500
                "
            >

                <Icon
                    name="location"
                    className="h-4 w-4"
                />

                Loading flight route...

            </div>
        );

    }

    if (!route) {

        return (
            <div
                className="
                    flex items-center gap-2
                    rounded-md
                    border border-slate-200
                    bg-slate-50
                    p-3 text-xs text-slate-500
                "
            >

                <Icon
                    name="location"
                    className="h-4 w-4"
                />

                Flight route unavailable

            </div>
        );

    }

    const distance =
        getDestinationDistance(flight, route);

    return (

        <div
            className="
                rounded-md
                border border-slate-200
                bg-slate-50
                px-3 py-2.5
            "
        >

            <div
                className="
                    grid
                    grid-cols-[1fr_76px_1fr]
                    items-center gap-2
                "
            >

                {/* DEPARTURE */}

                <div
                    className="min-w-0"
                    title={route.origin.name}
                >

                    <p
                        className="
                            text-[9px] font-medium
                            uppercase tracking-wide
                            text-slate-500
                        "
                    >
                        Departure
                    </p>

                    <p
                        className="
                            text-2xl font-semibold
                            tracking-tight text-slate-800
                        "
                    >
                        {route.origin.iataCode}
                    </p>

                    <p
                        className="
                            truncate text-xs
                            text-slate-600
                        "
                    >
                        {route.origin.municipality}
                    </p>

                </div>


                {/* ROUTE SYMBOL */}

                <div
                    className="
                        flex flex-col
                        items-center gap-0.5
                    "
                >

                    <div
                        className="
                            flex w-full
                            items-center gap-1
                        "
                    >

                        <span
                            className="
                                flex-1 border-t
                                border-dashed
                                border-slate-400
                            "
                        />

                        <Icon
                            name="plane"
                            className="
                                h-5 w-5 rotate-90
                                text-[#164e9b]
                            "
                        />

                        <span
                            className="
                                flex-1 border-t
                                border-dashed
                                border-slate-400
                            "
                        />

                    </div>

                    {distance !== null && (

                        <span
                            title="Direct distance from last observed position to reported destination"
                            className="
                                text-[10px]
                                font-medium tabular-nums
                                text-slate-600
                            "
                        >
                            {Math.round(distance).toLocaleString("en-US")} km
                        </span>

                    )}

                </div>


                {/* ARRIVAL */}

                <div
                    className="min-w-0 text-right"
                    title={route.destination.name}
                >

                    <p
                        className="
                            text-[9px] font-medium
                            uppercase tracking-wide
                            text-slate-500
                        "
                    >
                        Arrival
                    </p>

                    <p
                        className="
                            text-2xl font-semibold
                            tracking-tight text-slate-800
                        "
                    >
                        {route.destination.iataCode}
                    </p>

                    <p
                        className="
                            truncate text-xs
                            text-slate-600
                        "
                    >
                        {route.destination.municipality}
                    </p>

                </div>

            </div>


            {/* ROUTE DISCLAIMER */}

            <p
                className="
                    mt-2 border-t border-slate-200
                    pt-2 text-center text-[9px]
                    text-slate-500
                "
            >
                Reported route · ADSBDB · Unverified
            </p>

            {distance !== null && (

                <p
                    className="
                        mt-0.5 text-center
                        text-[9px] text-slate-500
                    "
                >
                    Direct distance from last observation
                </p>

            )}

        </div>

    );

}


// ==========================================
// MOBILE COMPACT ROUTE
// ==========================================

function MobileRouteCard({
    route,
    loading,
}: {
    route: FlightRouteDetails | null;
    loading: boolean;
}) {

    if (!route || loading) {

        return (

            <div
                className="
                    flex items-center gap-2
                    rounded-lg bg-slate-50
                    px-3 py-2.5
                    text-xs text-slate-500
                "
            >

                <Icon
                    name="location"
                    className="h-4 w-4"
                />

                {loading
                    ? "Loading reported route..."
                    : "Route unavailable"}

            </div>

        );

    }

    return (

        <div>

            <div
                className="
                    grid grid-cols-[1fr_48px_1fr]
                    items-center gap-2
                    rounded-lg
                    border border-slate-200
                    bg-slate-50
                    px-3 py-2
                "
            >

                <div
                    className="min-w-0"
                    title={route.origin.name}
                >

                    <p
                        className="
                            text-xl font-semibold
                            tracking-tight text-slate-800
                        "
                    >
                        {route.origin.iataCode}
                    </p>

                    <p
                        className="
                            truncate text-[11px]
                            text-slate-500
                        "
                    >
                        {route.origin.municipality}
                    </p>

                </div>


                <div
                    className="
                        flex flex-col
                        items-center gap-1
                    "
                >

                    <Icon
                        name="plane"
                        className="
                            h-5 w-5 rotate-90
                            text-[#164e9b]
                        "
                    />

                    <span
                        className="
                            w-full border-t
                            border-dashed
                            border-slate-300
                        "
                    />

                </div>


                <div
                    className="min-w-0 text-right"
                    title={route.destination.name}
                >

                    <p
                        className="
                            text-xl font-semibold
                            tracking-tight text-slate-800
                        "
                    >
                        {route.destination.iataCode}
                    </p>

                    <p
                        className="
                            truncate text-[11px]
                            text-slate-500
                        "
                    >
                        {route.destination.municipality}
                    </p>

                </div>

            </div>

            <p
                className="
                    mt-1 text-center text-[9px]
                    text-slate-500
                "
            >
                Reported route · ADSBDB · Unverified
            </p>

        </div>

    );

}


// ==========================================
// MOBILE COMPACT MEASUREMENT
// ==========================================

function MobileMeasurement({
    icon,
    label,
    value,
}: {
    icon: IconName;
    label: string;
    value: string;
}) {

    return (

        <div
            className="
                flex min-w-0
                items-center gap-2
                rounded-md bg-slate-50
                px-2.5 py-2
            "
        >

            <Icon
                name={icon}
                className="
                    h-5 w-5 shrink-0
                    text-slate-500
                "
            />

            <div className="min-w-0">

                <p
                    className="
                        text-[10px]
                        text-slate-500
                    "
                >
                    {label}
                </p>

                <p
                    className="
                        text-sm font-semibold
                        tabular-nums text-slate-800
                    "
                >
                    {value}
                </p>

            </div>

        </div>

    );

}


// ==========================================
// TRAJECTORY LEGEND
// ==========================================

function TrajectoryLegend({
    hasRoute,
}: {
    hasRoute: boolean;
}) {

    return (

        <div
            className="
                space-y-2
                rounded-md
                border border-slate-200
                bg-slate-50 p-2.5
                text-[10px]
                text-slate-600
            "
        >

            <div className="flex items-center gap-2">

                <span
                    className="
                        w-7 shrink-0
                        border-t-2
                        border-amber-600
                    "
                />

                Recorded trajectory

            </div>

            {hasRoute && (

                <div className="flex items-center gap-2">

                    <span
                        className="
                            w-7 shrink-0
                            border-t-2
                            border-dashed
                            border-amber-600
                        "
                    />

                    Estimated remaining route

                </div>

            )}

            <p
                className="
                    border-t border-slate-200
                    pt-2 leading-relaxed
                    text-slate-500
                "
            >
                Recording begins on aircraft selection.
                Positions may be extrapolated between
                observations. Estimated routes are not
                verified flight plans.
            </p>

        </div>

    );

}


// ==========================================
// MAIN FLIGHT INFORMATION PANEL
// ==========================================

export default function FlightInformationPanel({

    flight,

    details,

    detailsLoading,

    detailsError,

    onClose,

    isFollowing,

    onToggleFollowing,

}: FlightInformationPanelProps) {


    // ======================================
    // LOCAL UI STATE
    // ======================================

    const [activeTab, setActiveTab] =
        useState<PanelTab>("overview");

    const [mobileExpanded, setMobileExpanded] =
        useState(false);


    // ======================================
    // OBSERVATION CLOCK
    // ======================================

    const [now, setNow] = useState(
        () => Date.now() / 1000
    );

    useEffect(() => {

        const timer = setInterval(
            () => setNow(Date.now() / 1000),
            1000
        );

        return () => clearInterval(timer);

    }, []);


    // ======================================
    // AIRCRAFT ENRICHMENT
    // ======================================

    const aircraft =
        details?.aircraft ?? null;

    const photo =
        details?.photo ?? null;

    const route =
        details?.route ?? null;


    const callsign =
        flight.callsign?.trim() ||
        flight.icao24.toUpperCase();


    const operator =
        route?.airline ||
        aircraft?.registeredOwner ||
        "Operator unavailable";


    const aircraftModel = aircraft

        ? [
            aircraft.manufacturer,
            aircraft.type,
        ].filter(Boolean).join(" ")

        : "Aircraft type unavailable";


    // ======================================
    // TELEMETRY FRESHNESS
    // ======================================

    const observationAge =
        flight.timePosition === null

            ? null

            : now - flight.timePosition;


    const freshness =

        observationAge === null

            ? "Unknown"

            : observationAge < 0

                ? "Clock mismatch"

                : observationAge < 60

                    ? "Fresh"

                    : observationAge < 180

                        ? "Estimated"

                        : "Stale";


    const freshnessColor =

        freshness === "Fresh"

            ? "text-green-700"

            : freshness === "Estimated"

                ? "text-amber-700"

                : "text-slate-500";


    const freshnessDot =

        freshness === "Fresh"

            ? "bg-green-600"

            : freshness === "Estimated"

                ? "bg-amber-500"

                : "bg-slate-400";


    const ageLabel =

        observationAge === null

            ? "Age unavailable"

            : observationAge < 0

                ? "Clock mismatch"

                : `${Math.floor(observationAge)}s ago`;


    const telemetryProvider =

        flight.provider === "adsblol"

            ? "ADSB.lol"

            : flight.provider === "opensky"

                ? "OpenSky"

                : "Unknown";


    // ======================================
    // TAB CONFIGURATION
    // ======================================

    const tabs: {
        id: PanelTab;
        label: string;
    }[] = [

        {
            id: "overview",
            label: "Overview",
        },

        {
            id: "aircraft",
            label: "Aircraft",
        },

        {
            id: "technical",
            label: "Technical",
        },

    ];


    // ======================================
    // EXPAND MOBILE SHEET
    // ======================================

    function expandMobileSheet() {

        setActiveTab("overview");

        setMobileExpanded(true);

    }


    function toggleMobileSheet() {

        setMobileExpanded(previous => !previous);

    }


    // ======================================
    // RENDER
    // ======================================

    return (

        <aside

            aria-label="Selected aircraft information"

            className={`
                absolute inset-x-0 bottom-0 z-50
                flex flex-col overflow-hidden
                rounded-t-2xl
                border-t border-slate-300
                bg-white text-slate-800
                shadow-lg

                ${
                    mobileExpanded

                        ? "max-h-[85%]"

                        : "max-h-[48%]"
                }

                sm:inset-x-auto
                sm:bottom-auto
                sm:left-4 sm:top-4
                sm:w-[350px]
                sm:max-h-[calc(100%-3.5rem)]
                sm:rounded-lg sm:border

                lg:left-6
                lg:w-[365px]
            `}

        >


            {/* ================================= */}
            {/* MOBILE BOTTOM SHEET HANDLE */}
            {/* ================================= */}

            <button

                type="button"

                aria-label={
                    mobileExpanded

                        ? "Collapse flight information"

                        : "Expand flight information"
                }

                aria-expanded={mobileExpanded}

                onClick={toggleMobileSheet}

                className="
                    flex w-full shrink-0
                    items-center justify-center
                    py-2.5
                    sm:hidden
                "

            >

                <span
                    className="
                        h-1 w-9
                        rounded-full bg-slate-300
                    "
                />

            </button>


            {/* ================================= */}
            {/* FIXED AIRCRAFT IDENTITY HEADER */}
            {/* ================================= */}

            <header
                className="
                    flex shrink-0
                    items-center gap-3
                    px-3 py-3
                "
            >

                {/* SELECTED AIRCRAFT ICON */}

                <div
                    className="
                        grid h-10 w-10
                        shrink-0 place-items-center
                        rounded-md
                        border border-amber-200
                        bg-amber-50
                        text-amber-700
                    "
                >

                    <Icon
                        name="plane"
                        className="h-6 w-6"
                    />

                </div>


                {/* AIRCRAFT IDENTITY */}

                <div className="min-w-0 flex-1">

                    <h2
                        title={callsign}
                        className="
                            truncate text-lg
                            font-semibold
                            leading-tight tracking-tight
                        "
                    >
                        {callsign}
                    </h2>

                    <p
                        className="
                            mt-0.5 truncate
                            text-[11px] text-slate-500
                        "
                    >

                        {aircraft?.registration ||
                            flight.icao24.toUpperCase()}

                        {aircraft?.icaoType && (
                            ` · ${aircraft.icaoType}`
                        )}

                    </p>

                </div>


                {/* FOLLOW CONTROL */}

                <button

                    type="button"

                    aria-pressed={isFollowing}

                    aria-label={
                        isFollowing

                            ? "Stop following aircraft"

                            : "Follow aircraft"
                    }

                    title={
                        isFollowing

                            ? "Following aircraft — click or drag globe to stop"

                            : "Follow aircraft"
                    }

                    onClick={onToggleFollowing}

                    className={`
                        grid h-11 w-11 shrink-0
                        place-items-center
                        rounded-md border
                        transition-colors
                        focus-visible:outline-2
                        focus-visible:outline-blue-600

                        sm:h-9 sm:w-9

                        ${
                            isFollowing

                                ? "border-blue-200 bg-blue-100 text-blue-800"

                                : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-blue-50 hover:text-blue-800"
                        }
                    `}

                >

                    <Icon name="follow" />

                </button>


                {/* CLOSE PANEL */}

                <button

                    type="button"

                    aria-label="Close aircraft information"

                    title="Close panel"

                    onClick={onClose}

                    className="
                        grid h-10 w-10
                        shrink-0 place-items-center
                        rounded-md text-slate-500
                        transition-colors
                        hover:bg-slate-100
                        hover:text-slate-800
                        focus-visible:outline-2
                        focus-visible:outline-blue-600

                        sm:h-8 sm:w-8
                    "

                >

                    <Icon
                        name="close"
                        className="h-4 w-4"
                    />

                </button>

            </header>


            {/* ================================= */}
            {/* COLLAPSED MOBILE SUMMARY */}
            {/* ================================= */}

            {!mobileExpanded && (

                <section
                    className="
                        min-h-0 overflow-y-auto
                        overscroll-contain
                        px-3 pb-2
                        [scrollbar-width:thin]
                        [scrollbar-color:#cbd5e1_transparent]
                        sm:hidden
                    "
                >

                    {/* OPERATOR AND FLIGHT STATUS */}

                    <div
                        className="
                            mb-2 flex flex-wrap
                            items-center justify-between
                            gap-x-3 gap-y-1
                        "
                    >

                        <p
                            title={operator}
                            className="
                                min-w-0 flex-1 truncate
                                text-xs font-semibold
                                text-slate-700
                            "
                        >
                            {operator}
                        </p>

                        <span
                            className="
                                flex shrink-0
                                items-center gap-1.5
                                text-[10px]
                            "
                        >

                            <span className="text-blue-800">

                                {flight.onGround

                                    ? "On ground"

                                    : "Airborne"}

                            </span>

                            <span
                                aria-hidden="true"
                                className="text-slate-300"
                            >
                                ·
                            </span>

                            <span
                                className={`
                                    flex items-center gap-1
                                    ${freshnessColor}
                                `}
                            >

                                <span
                                    className={`
                                        h-1.5 w-1.5
                                        rounded-full
                                        ${freshnessDot}
                                    `}
                                />

                                {freshness}

                            </span>

                        </span>

                    </div>


                    {/* COMPACT MOBILE ROUTE */}

                    <MobileRouteCard
                        route={route}
                        loading={detailsLoading}
                    />


                    {/* PRIMARY MOBILE TELEMETRY */}

                    <div
                        className="
                            mt-2 grid
                            grid-cols-2 gap-2
                        "
                    >

                        <MobileMeasurement

                            icon="altitude"

                            label="Baro. altitude"

                            value={formatMeasurement(
                                flight.baroAltitudeMeters,
                                1 / 0.3048,
                                "ft"
                            )}

                        />

                        <MobileMeasurement

                            icon="speed"

                            label="Ground speed"

                            value={formatMeasurement(
                                flight.velocityMps,
                                3600 / 1852,
                                "kt"
                            )}

                        />

                    </div>

                </section>

            )}


            {/* ================================= */}
            {/* MOBILE EXPAND / COLLAPSE BUTTON */}
            {/* ================================= */}

            <div
                className="
                    shrink-0 px-3 pb-2
                    sm:hidden
                "
            >

                <button

                    type="button"

                    aria-expanded={mobileExpanded}

                    onClick={
                        mobileExpanded

                            ? toggleMobileSheet

                            : expandMobileSheet
                    }

                    className="
                        flex min-h-10 w-full
                        items-center justify-center
                        gap-2 rounded-lg
                        border border-blue-200
                        bg-blue-50
                        px-3 py-2
                        text-xs font-semibold
                        text-blue-800
                        transition-colors
                        active:bg-blue-100
                    "

                >

                    {mobileExpanded

                        ? "Collapse details"

                        : "Flight details"}

                    <Icon
                        name={
                            mobileExpanded

                                ? "chevron-down"

                                : "chevron-up"
                        }
                        className="h-4 w-4"
                    />

                </button>

            </div>


            {/* ================================= */}
            {/* TAB NAVIGATION */}
            {/* ================================= */}

            <nav

                aria-label="Aircraft information sections"

                className={`
                    shrink-0 grid-cols-3
                    border-y border-slate-200
                    bg-slate-50 px-2

                    ${
                        mobileExpanded

                            ? "grid"

                            : "hidden"
                    }

                    sm:grid
                `}

            >

                {tabs.map(tab => (

                    <button

                        key={tab.id}

                        type="button"

                        aria-pressed={
                            activeTab === tab.id
                        }

                        onClick={() =>
                            setActiveTab(tab.id)
                        }

                        className={`
                            border-b-2
                            px-2 py-2.5
                            text-xs font-medium
                            transition-colors

                            ${
                                activeTab === tab.id

                                    ? "border-[#164e9b] bg-white text-blue-800"

                                    : "border-transparent text-slate-500 hover:text-slate-800"
                            }
                        `}

                    >
                        {tab.label}
                    </button>

                ))}

            </nav>


            {/* ================================= */}
            {/* TAB CONTENT */}
            {/* ================================= */}

            <div

                key={activeTab}

                className={`
                    min-h-0 overflow-y-auto
                    overscroll-contain
                    [scrollbar-width:thin]
                    [scrollbar-color:#cbd5e1_transparent]

                    ${
                        mobileExpanded

                            ? "block"

                            : "hidden"
                    }

                    sm:block
                `}

            >


                {/* ================================= */}
                {/* OVERVIEW TAB */}
                {/* ================================= */}

                {activeTab === "overview" && (

                    <section className="space-y-3 p-3">

                        {/* AIRCRAFT SUMMARY */}

                        <div
                            className="
                                flex items-start gap-3
                            "
                        >

                            <AircraftPhotograph

                                key={`${flight.icao24}:${photo?.url ?? "none"}`}

                                photo={photo}

                                loading={detailsLoading}

                            />


                            <div
                                className="
                                    min-w-0 flex-1
                                    space-y-1.5
                                "
                            >

                                {/* OPERATOR */}

                                <p
                                    className="
                                        text-sm font-semibold
                                        leading-snug text-slate-800
                                    "
                                >
                                    {operator}
                                </p>


                                {/* AIRCRAFT MODEL */}

                                <p
                                    title={aircraftModel}
                                    className="
                                        line-clamp-2
                                        text-[11px]
                                        leading-snug text-slate-500
                                    "
                                >
                                    {aircraftModel}
                                </p>


                                {/* AIRCRAFT STATUS */}

                                <div
                                    className="
                                        flex flex-wrap
                                        items-center
                                        gap-x-2 gap-y-1
                                        text-[10px]
                                    "
                                >

                                    <span
                                        className="
                                            inline-flex
                                            items-center gap-1
                                            font-medium text-blue-800
                                        "
                                    >

                                        <Icon
                                            name="plane"
                                            className="h-3 w-3"
                                        />

                                        {flight.onGround

                                            ? "On ground"

                                            : "Airborne"}

                                    </span>

                                    <span
                                        className="text-slate-300"
                                        aria-hidden="true"
                                    >
                                        ·
                                    </span>

                                    <span
                                        className={`
                                            inline-flex
                                            items-center gap-1
                                            ${freshnessColor}
                                        `}
                                    >

                                        <span
                                            className={`
                                                h-1.5 w-1.5
                                                rounded-full
                                                ${freshnessDot}
                                            `}
                                        />

                                        {freshness}

                                    </span>

                                </div>


                                {/* FOLLOW STATUS */}

                                {isFollowing && (

                                    <p
                                        className="
                                            flex items-center
                                            gap-1 text-[10px]
                                            font-medium text-blue-700
                                        "
                                    >

                                        <Icon
                                            name="follow"
                                            className="h-3 w-3"
                                        />

                                        Following aircraft

                                    </p>

                                )}

                            </div>

                        </div>


                        {/* REPORTED FLIGHT ROUTE */}

                        <RouteCard

                            flight={flight}

                            route={route}

                            loading={detailsLoading}

                        />


                        {/* PRIMARY TELEMETRY */}

                        <div className="grid grid-cols-2 gap-2">

                            <TelemetryTile

                                icon="altitude"

                                label="Baro. altitude"

                                value={formatNumber(
                                    flight.baroAltitudeMeters,
                                    1 / 0.3048
                                )}

                                unit="ft"

                            />

                            <TelemetryTile

                                icon="speed"

                                label="Ground speed"

                                value={formatNumber(
                                    flight.velocityMps,
                                    3600 / 1852
                                )}

                                unit="kt"

                            />

                            <TelemetryTile

                                icon="compass"

                                label="True track"

                                value={formatNumber(
                                    flight.trueTrackDegrees,
                                    1,
                                    1
                                )}

                                unit="°"

                            />

                            <TelemetryTile

                                icon="vertical"

                                label="Vertical rate"

                                value={formatNumber(
                                    flight.verticalRateMps,
                                    60 / 0.3048
                                )}

                                unit="ft/min"

                            />

                        </div>


                        {/* OPTIONAL ENRICHMENT ERROR */}

                        {detailsError && (

                            <p
                                className="
                                    flex items-start
                                    gap-1.5 text-[10px]
                                    leading-relaxed text-slate-500
                                "
                            >

                                <Icon
                                    name="info"
                                    className="h-3.5 w-3.5 shrink-0"
                                />

                                <span>
                                    Additional aircraft information
                                    unavailable. Telemetry is shown
                                    independently.
                                </span>

                            </p>

                        )}

                    </section>

                )}


                {/* ================================= */}
                {/* AIRCRAFT TAB */}
                {/* ================================= */}

                {activeTab === "aircraft" && (

                    <section className="space-y-3 p-3">

                        {/* AIRCRAFT MODEL SUMMARY */}

                        <div
                            className="
                                flex items-center gap-2
                                rounded-md
                                border border-slate-200
                                bg-slate-50 p-2.5
                            "
                        >

                            <div
                                className="
                                    grid h-9 w-9
                                    shrink-0 place-items-center
                                    rounded-md bg-blue-100
                                    text-[#164e9b]
                                "
                            >

                                <Icon name="plane" />

                            </div>

                            <div className="min-w-0">

                                <p
                                    className="
                                        text-xs font-semibold
                                        leading-snug
                                    "
                                >
                                    {aircraftModel}
                                </p>

                                <p
                                    className="
                                        mt-0.5 text-[10px]
                                        text-slate-500
                                    "
                                >
                                    {aircraft?.icaoType ||
                                        "ICAO type unavailable"}
                                </p>

                            </div>

                        </div>


                        {/* LOADING INDICATOR */}

                        {detailsLoading && (

                            <p className="text-xs text-slate-500">
                                Loading aircraft information...
                            </p>

                        )}


                        {/* AIRCRAFT SPECIFICATIONS */}

                        <dl>

                            <DetailRow

                                label="Registration"

                                value={
                                    aircraft?.registration ?? "—"
                                }

                            />

                            <DetailRow

                                label="ICAO24"

                                value={
                                    flight.icao24.toUpperCase()
                                }

                            />

                            <DetailRow

                                label="Manufacturer"

                                value={
                                    aircraft?.manufacturer ?? "—"
                                }

                            />

                            <DetailRow

                                label="Aircraft type"

                                value={
                                    aircraft?.type ?? "—"
                                }

                            />

                            <DetailRow

                                label="ICAO type"

                                value={
                                    aircraft?.icaoType ?? "—"
                                }

                            />

                            <DetailRow

                                label="Registered owner"

                                value={
                                    aircraft?.registeredOwner ?? "—"
                                }

                            />

                            <DetailRow

                                label="Owner country"

                                value={
                                    aircraft?.registeredOwnerCountry ?? "—"
                                }

                            />

                            <DetailRow

                                label="ICAO origin country"

                                value={
                                    flight.originCountry ?? "—"
                                }

                            />

                        </dl>


                        {/* AIRPORT INFORMATION */}

                        {route && (

                            <div
                                className="
                                    space-y-2
                                    rounded-md
                                    border border-slate-200
                                    bg-slate-50 p-2.5
                                "
                            >

                                {/* DEPARTURE AIRPORT */}

                                <div
                                    className="
                                        flex items-start gap-2
                                    "
                                >

                                    <Icon
                                        name="location"
                                        className="
                                            mt-0.5 h-4 w-4
                                            shrink-0 text-slate-500
                                        "
                                    />

                                    <div>

                                        <p
                                            className="
                                                text-[10px]
                                                text-slate-500
                                            "
                                        >
                                            Reported departure
                                        </p>

                                        <p
                                            className="
                                                text-xs font-medium
                                            "
                                        >
                                            {route.origin.iataCode}

                                            {" · "}

                                            {route.origin.name}
                                        </p>

                                    </div>

                                </div>


                                {/* ARRIVAL AIRPORT */}

                                <div
                                    className="
                                        flex items-start gap-2
                                    "
                                >

                                    <Icon
                                        name="location"
                                        className="
                                            mt-0.5 h-4 w-4
                                            shrink-0 text-slate-500
                                        "
                                    />

                                    <div>

                                        <p
                                            className="
                                                text-[10px]
                                                text-slate-500
                                            "
                                        >
                                            Reported arrival
                                        </p>

                                        <p
                                            className="
                                                text-xs font-medium
                                            "
                                        >
                                            {route.destination.iataCode}

                                            {" · "}

                                            {route.destination.name}
                                        </p>

                                    </div>

                                </div>

                            </div>

                        )}


                        {/* DATA SOURCE */}

                        <p className="text-[10px] text-slate-500">

                            Aircraft and route information:{" "}

                            <a
                                href="https://www.adsbdb.com/"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="
                                    text-blue-800
                                    hover:underline
                                "
                            >
                                ADSBDB
                            </a>

                            .

                        </p>

                    </section>

                )}


                {/* ================================= */}
                {/* TECHNICAL TAB */}
                {/* ================================= */}

                {activeTab === "technical" && (

                    <section className="space-y-3 p-3">

                        {/* OBSERVED POSITION */}

                        <div
                            className="
                                rounded-md
                                border border-slate-200
                                bg-slate-50 p-2.5
                            "
                        >

                            <div
                                className="
                                    mb-2 flex items-center gap-1.5
                                    text-[10px] font-medium
                                    text-slate-500
                                "
                            >

                                <Icon
                                    name="location"
                                    className="h-3.5 w-3.5"
                                />

                                Last observed position

                            </div>


                            {/* COORDINATES */}

                            <div className="grid grid-cols-2 gap-3">

                                <div>

                                    <p
                                        className="
                                            text-[10px]
                                            text-slate-500
                                        "
                                    >
                                        Latitude
                                    </p>

                                    <p
                                        className="
                                            mt-0.5 font-mono
                                            text-xs font-medium
                                            text-slate-800
                                        "
                                    >
                                        {flight.latitude.toFixed(6)}°
                                    </p>

                                </div>

                                <div>

                                    <p
                                        className="
                                            text-[10px]
                                            text-slate-500
                                        "
                                    >
                                        Longitude
                                    </p>

                                    <p
                                        className="
                                            mt-0.5 font-mono
                                            text-xs font-medium
                                            text-slate-800
                                        "
                                    >
                                        {flight.longitude.toFixed(6)}°
                                    </p>

                                </div>

                            </div>

                        </div>


                        {/* TECHNICAL TELEMETRY */}

                        <dl>

                            <DetailRow

                                label="Geometric altitude"

                                value={formatMeasurement(
                                    flight.geoAltitudeMeters,
                                    1 / 0.3048,
                                    "ft"
                                )}

                            />

                            <DetailRow

                                label="Baro. altitude"

                                value={formatMeasurement(
                                    flight.baroAltitudeMeters,
                                    1 / 0.3048,
                                    "ft"
                                )}

                            />

                            <DetailRow

                                label="Squawk"

                                value={flight.squawk ?? "—"}

                            />

                            <DetailRow

                                label="Ground speed"

                                value={formatMeasurement(
                                    flight.velocityMps,
                                    3600 / 1852,
                                    "kt"
                                )}

                            />

                            <DetailRow

                                label="True track"

                                value={formatMeasurement(
                                    flight.trueTrackDegrees,
                                    1,
                                    "°",
                                    1
                                )}

                            />

                            <DetailRow

                                label="Vertical rate"

                                value={formatMeasurement(
                                    flight.verticalRateMps,
                                    60 / 0.3048,
                                    "ft/min"
                                )}

                            />

                            <DetailRow

                                label="Telemetry source"

                                value={telemetryProvider}

                            />

                            <DetailRow

                                label="Position age"

                                value={ageLabel}

                            />

                        </dl>


                        {/* TRAJECTORY LEGEND */}

                        <TrajectoryLegend
                            hasRoute={route !== null}
                        />

                    </section>

                )}

            </div>


            {/* ================================= */}
            {/* FIXED TELEMETRY FOOTER */}
            {/* ================================= */}

            <footer
                className="
                    flex shrink-0
                    items-center justify-between
                    gap-2
                    border-t border-slate-200
                    bg-slate-50
                    px-3 py-2
                    text-[10px] text-slate-500
                "
            >

                {/* OBSERVATION AGE */}

                <span

                    title="Age of last received aircraft position"

                    className="
                        flex min-w-0
                        items-center gap-1.5
                    "

                >

                    <Icon
                        name="clock"
                        className="h-3.5 w-3.5 shrink-0"
                    />

                    <span className="tabular-nums">

                        {ageLabel}

                    </span>

                </span>


                {/* TELEMETRY PROVIDER */}

                <span
                    className="
                        flex items-center gap-1.5
                    "
                >

                    <Icon
                        name="radio"
                        className="h-3.5 w-3.5"
                    />

                    {telemetryProvider}

                </span>

            </footer>


            {/* MOBILE MAP ATTRIBUTION */}

            <MobileMapAttribution />


            {/* SAFE AREA WHEN CARTO IS DISABLED */}

            {!process.env.NEXT_PUBLIC_CARTO_API_KEY && (

                <div
                    className="
                        shrink-0 bg-slate-50
                        pb-[env(safe-area-inset-bottom)]
                        sm:hidden
                    "
                />

            )}

        </aside>

    );

}