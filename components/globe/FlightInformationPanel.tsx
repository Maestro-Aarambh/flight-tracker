"use client";

import { useEffect, useState } from "react";

import type { Flight } from "@/lib/flight";

import type {
    AircraftDetails,
    AircraftPhoto,
    FlightRouteDetails,
} from "@/lib/aircraft-details";


// =============================================
// COMPONENT PROPS
// =============================================

interface FlightInformationPanelProps {
    flight: Flight;
    details: AircraftDetails | null;
    detailsLoading: boolean;
    detailsError: string | null;
    onClose: () => void;
    isFollowing: boolean;
    onToggleFollowing: () => void;
}


// =============================================
// FORMAT MEASUREMENTS
// =============================================

function formatMeasurement(
    value: number | null,
    multiplier: number,
    unit: string,
    decimals = 0
): string {

    if (
        value === null ||
        !Number.isFinite(value)
    ) {
        return "—";
    }

    const formatted = (value * multiplier)
        .toLocaleString("en-US", {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
        });

    return unit === "°"
        ? `${formatted}°`
        : `${formatted} ${unit}`;
}


// =============================================
// AIRCRAFT SVG ICON
// =============================================

function AircraftIcon({
    className = "h-6 w-6",
}: {
    className?: string;
}) {

    return (
        <svg
            className={className}
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
        >
            <path d="
                M12 2
                c1 0 1.5 1 1.5 2.5
                V9 L22 14 V16
                L13.5 13.5 V19
                L17 21 V22 L12 21
                L7 22 V21 L10.5 19
                V13.5 L2 16 V14
                L10.5 9 V4.5
                C10.5 3 11 2 12 2
            " />
        </svg>
    );
}


// =============================================
// AIRCRAFT PHOTOGRAPH
// =============================================

function AircraftPhotograph({
    photo,
    loading,
}: {
    photo: AircraftPhoto | null;
    loading: boolean;
}) {

    const [failed, setFailed] = useState(false);


    // LOADING STATE

    if (loading) {

        return (
            <div
                className="
                    flex h-24 items-center
                    justify-center
                    border-y border-neutral-200
                    bg-neutral-100
                    text-xs text-neutral-500
                "
            >
                Loading aircraft photograph...
            </div>
        );
    }


    // PHOTOGRAPH UNAVAILABLE

    if (!photo || failed) {

        return (
            <div
                className="
                    flex items-center
                    justify-center gap-2
                    border-y border-neutral-200
                    bg-neutral-100
                    px-4 py-5
                    text-neutral-500
                "
            >

                <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden="true"
                >
                    <rect
                        x="3"
                        y="3"
                        width="18"
                        height="18"
                        rx="2"
                    />

                    <circle
                        cx="8.5"
                        cy="8.5"
                        r="1.5"
                    />

                    <path d="m21 15-5-5L5 21" />
                </svg>

                <span className="text-xs">
                    Aircraft photograph unavailable
                </span>

            </div>
        );
    }


    // IDENTIFY PHOTOGRAPH PROVIDER

    const providerName =
        photo.provider === "airport-data"
            ? "Airport-Data.com"
            : "Planespotters.net";


    // ACTUAL AIRCRAFT PHOTOGRAPH

    return (

        <figure className="border-y border-neutral-200">

            <a
                href={photo.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block"
                aria-label={`View aircraft photograph on ${providerName}`}
            >

                {/* eslint-disable-next-line @next/next/no-img-element */}

                <img
                    src={photo.url}
                    alt="Photograph of the selected aircraft"
                    onError={() => setFailed(true)}
                    referrerPolicy="no-referrer"
                    className="
                        aspect-video w-full
                        object-contain
                        bg-neutral-100
                    "
                />

            </a>


            {/* DYNAMIC PHOTOGRAPH ATTRIBUTION */}

            <figcaption
                className="
                    flex flex-wrap items-center
                    gap-x-1
                    px-3 py-2
                    text-[10px]
                    text-neutral-500
                "
            >

                {photo.photographer && (
                    <span>
                        © {photo.photographer}
                        {" · "}
                    </span>
                )}

                <span>Photo source:</span>

                <a
                    href={photo.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="
                        inline-flex items-center
                        gap-1 underline
                        hover:text-neutral-900
                    "
                >

                    {providerName}

                    <svg
                        width="10"
                        height="10"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                    >
                        <path d="M13 5h6v6M19 5l-9 9" />
                        <path d="M19 13v6H5V5h6" />
                    </svg>

                </a>

            </figcaption>

        </figure>
    );
}


// =============================================
// MEASUREMENT COMPONENT
// =============================================

function Measurement({
    label,
    value,
}: {
    label: string;
    value: string;
}) {

    return (
        <div className="space-y-1">

            <p className="text-[11px] text-neutral-500">
                {label}
            </p>

            <p
                className="
                    text-lg font-semibold
                    tabular-nums text-neutral-900
                "
            >
                {value}
            </p>

        </div>
    );
}


// =============================================
// DETAIL ROW
// =============================================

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
                flex items-center
                justify-between gap-4
                py-2 text-xs
            "
        >

            <span className="text-neutral-500">
                {label}
            </span>

            <span
                className="
                    text-right font-medium
                    tabular-nums text-neutral-800
                "
            >
                {value}
            </span>

        </div>
    );
}


// =============================================
// TRAJECTORY LEGEND
// =============================================

function TrajectoryLegend({
    hasRoute,
}: {
    hasRoute: boolean;
}) {

    return (

        <div
            className="
                mt-4 space-y-2
                text-[10px]
                text-neutral-500
            "
        >

            {/* RECORDED TRAJECTORY */}

            <div className="flex items-center gap-2">

                <span
                    className="
                        w-7 shrink-0
                        border-t-2
                        border-amber-600
                    "
                />

                Recorded aircraft trajectory

            </div>


            {/* ESTIMATED REMAINING ROUTE */}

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
                    pt-1 leading-relaxed
                    text-neutral-500
                "
            >
                Trajectory recording begins when
                the aircraft is selected.
            </p>

        </div>
    );
}


// =============================================
// MAIN INFORMATION PANEL
// =============================================

// Route assessment uses observed positions, not extrapolated coordinates.
const ROUTE_EARTH_RADIUS_KM = 6371;
const MAX_ASSESSMENT_AGE_SECONDS = 180;
const MIN_ASSESSMENT_SPEED_MPS = 30;
const NEAR_DESTINATION_KM = 100;
const TRACK_MISMATCH_DEGREES = 90;

function getRouteGeometry(flight: Flight, route: FlightRouteDetails) {
    const { latitude, longitude } = flight;
    const destination = route.destination;
    if (![latitude, longitude, destination.latitude, destination.longitude].every(Number.isFinite) ||
        Math.abs(latitude) > 90 || Math.abs(destination.latitude) > 90 ||
        Math.abs(longitude) > 180 || Math.abs(destination.longitude) > 180) {
        return null;
    }

    const radians = Math.PI / 180;
    const lat1 = latitude * radians;
    const lat2 = destination.latitude * radians;
    const deltaLat = lat2 - lat1;
    const deltaLon = (destination.longitude - longitude) * radians;
    const a = Math.sin(deltaLat / 2) ** 2 +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
    const distanceKm = 2 * ROUTE_EARTH_RADIUS_KM *
        Math.asin(Math.sqrt(Math.max(0, Math.min(1, a))));

    const y = Math.sin(deltaLon) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) -
        Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLon);
    const bearing = Math.hypot(x, y) < 1e-10
        ? null
        : (Math.atan2(y, x) / radians + 360) % 360;
    const track = flight.trueTrackDegrees;
    const normalizedTrack = track !== null && Number.isFinite(track)
        ? ((track % 360) + 360) % 360
        : null;
    const difference = bearing !== null && normalizedTrack !== null
        ? Math.abs((normalizedTrack - bearing + 540) % 360 - 180)
        : null;

    return { distanceKm, bearing, track: normalizedTrack, difference };
}

function RouteConsistency({ flight, route, observationAge }: {
    flight: Flight;
    route: FlightRouteDetails;
    observationAge: number | null;
}) {
    const geometry = getRouteGeometry(flight, route);
    const stale = observationAge === null || !Number.isFinite(observationAge) ||
        observationAge < 0 || observationAge >= MAX_ASSESSMENT_AGE_SECONDS;
    let heading = "Insufficient telemetry";
    let explanation = "A recent position and usable ground track are required.";
    let warning = false;
    let assessable = false;

    if (stale) {
        explanation = "Position data is stale or unavailable. Route consistency cannot be assessed.";
    } else if (flight.onGround) {
        heading = "Aircraft on ground";
        explanation = "Ground movement is not used to assess the reported flight route.";
    } else if (!geometry || geometry.difference === null || flight.velocityMps === null ||
        !Number.isFinite(flight.velocityMps) || flight.velocityMps < MIN_ASSESSMENT_SPEED_MPS) {
        explanation = "Position, track or ground speed is insufficient for a directional comparison.";
    } else if (geometry.distanceKm <= NEAR_DESTINATION_KM) {
        heading = "Near reported destination";
        explanation = "Approach paths and holding patterns may differ from a direct bearing.";
    } else {
        assessable = true;
        warning = geometry.difference >= TRACK_MISMATCH_DEGREES;
        heading = warning ? "Route consistency uncertain" : "Track broadly consistent";
        explanation = warning
            ? "Reported ground track points away from the listed destination. The route may be outdated, or the aircraft may be maneuvering."
            : "Reported ground track broadly agrees with the destination direction. This does not verify the flight route.";
    }

    const formatAngle = (angle: number | null) => angle === null
        ? "—" : `${Math.round(angle) % 360}°`;

    return (
        <div className={`mt-4 rounded-md border px-3 py-3 text-xs ${warning ? "border-amber-300 bg-amber-50 text-amber-900" : "border-neutral-200 bg-neutral-100 text-neutral-700"}`}>
            <div className="flex items-center gap-2 font-semibold">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                    {warning ? <><path d="M12 3 2 21h20L12 3Z" strokeLinejoin="round"/><path d="M12 9v5m0 3v.5" strokeLinecap="round"/></> : <><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.5" strokeLinecap="round"/></>}
                </svg>
                {heading}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed">{explanation}</p>
            {geometry && (
                <dl className="mt-3 space-y-1.5 border-t border-current/10 pt-2 text-[11px] tabular-nums">
                    <div className="flex justify-between gap-2"><dt>{stale ? "Last observed distance" : "Direct distance"}</dt><dd>{Math.round(geometry.distanceKm).toLocaleString("en-US")} km</dd></div>
                    <div className="flex justify-between gap-2"><dt>Reported ground track</dt><dd>{formatAngle(geometry.track)}</dd></div>
                    <div className="flex justify-between gap-2"><dt>Direct destination bearing</dt><dd>{formatAngle(geometry.bearing)}</dd></div>
                    {assessable && <div className="flex justify-between gap-2"><dt>Track difference</dt><dd>{Math.round(geometry.difference!)}°</dd></div>}
                </dl>
            )}
            <p className="mt-2 text-[10px] leading-relaxed">Route supplied by ADSBDB; current journey not verified. Distance is from the last received position, not a flight-plan distance.</p>
        </div>
    );
}


export default function FlightInformationPanel({
    flight,
    details,
    detailsLoading,
    detailsError,
    onClose,
    isFollowing,
    onToggleFollowing,
}: FlightInformationPanelProps) {


    // =========================================
    // CURRENT TIME
    // =========================================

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


    // =========================================
    // AIRCRAFT ENRICHMENT
    // =========================================

    const aircraft = details?.aircraft ?? null;

    const photo = details?.photo ?? null;

    const route = details?.route ?? null;


    // =========================================
    // TELEMETRY FRESHNESS
    // =========================================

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
                : "text-neutral-600";


    // =========================================
    // RENDER INFORMATION PANEL
    // =========================================

    return (

        <aside
            aria-label="Selected aircraft information"
            className="
                absolute left-4 top-4 z-50
                flex w-[350px]
                max-w-[calc(100%-2rem)]
                max-h-[calc(100dvh-4rem)]
                flex-col overflow-hidden
                rounded-md
                border border-neutral-300
                bg-[#fafafa]
                text-neutral-900
                shadow-md
            "
        >

            {/* FIXED HEADER */}

            <header
                className="
                    flex shrink-0 items-center
                    justify-between
                    border-b border-neutral-200
                    px-4 py-3
                "
            >

                <span
                    className="
                        text-xs font-medium
                        text-neutral-600
                    "
                >
                    Flight information
                </span>

                <button
                    type="button"
                    aria-label="Close aircraft information"
                    onClick={onClose}
                    className="
                        rounded-sm p-1
                        text-neutral-500
                        transition-colors
                        hover:bg-neutral-200
                        hover:text-neutral-900
                    "
                >

                    <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        aria-hidden="true"
                    >
                        <path d="m6 6 12 12M18 6 6 18" />
                    </svg>

                </button>

            </header>


            {/* FOLLOW CONTROL — remains visible while scrolling */}
            <div className="shrink-0 border-b border-neutral-200 px-4 py-3">
                <button
                    type="button"
                    aria-pressed={isFollowing}
                    onClick={onToggleFollowing}
                    className={`flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors ${
                        isFollowing
                            ? "border-neutral-800 bg-neutral-800 text-white hover:bg-neutral-700"
                            : "border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100"
                    }`}
                >
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none"
                        stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="7" />
                        <circle cx="12" cy="12" r="2" />
                        <path d="M12 2v5m0 10v5M2 12h5m10 0h5" />
                    </svg>
                    <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold">
                            {isFollowing ? "Following aircraft" : "Follow aircraft"}
                        </span>
                        <span className={`mt-0.5 block text-[10px] ${isFollowing ? "text-neutral-300" : "text-neutral-500"}`}>
                            {isFollowing ? "Drag globe to stop following" : "Keep selected aircraft centred"}
                        </span>
                    </span>
                    <span aria-hidden="true" className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 ${isFollowing ? "justify-end bg-amber-600" : "justify-start bg-neutral-300"}`}>
                        <span className="h-4 w-4 rounded-full bg-white" />
                    </span>
                </button>
            </div>

            {/* SCROLLABLE CONTENT */}

            <div className="min-h-0 overflow-y-auto">


                {/* ================================= */}
                {/* FLIGHT IDENTITY */}
                {/* ================================= */}

                <section className="px-4 py-4">

                    <h2
                        className="
                            text-2xl font-semibold
                            tracking-tight
                        "
                    >
                        {flight.callsign?.trim() ||
                            flight.icao24.toUpperCase()}
                    </h2>

                    <p className="mt-1 text-sm text-neutral-600">

                        {route?.airline ||
                            aircraft?.registeredOwner ||
                            "Operator unavailable"}

                    </p>

                    <p
                        className="
                            mt-2 font-mono
                            text-[11px] text-neutral-500
                        "
                    >

                        {aircraft?.registration && (
                            <>
                                {aircraft.registration}
                                {" · "}
                            </>
                        )}

                        {flight.icao24.toUpperCase()}

                    </p>

                </section>


                {/* ================================= */}
                {/* AIRCRAFT PHOTOGRAPH */}
                {/* ================================= */}

                <AircraftPhotograph
                    key={`${flight.icao24}:${photo?.url ?? "no-photo"}`}
                    photo={photo}
                    loading={detailsLoading}
                />


                {/* ================================= */}
                {/* AIRCRAFT MODEL */}
                {/* ================================= */}

                {aircraft && (

                    <section
                        className="
                            border-b border-neutral-200
                            px-4 py-3
                        "
                    >

                        <p className="text-sm font-semibold">

                            {aircraft.manufacturer}

                            {" "}

                            {aircraft.type}

                        </p>

                        <p className="mt-1 text-xs text-neutral-500">

                            {aircraft.icaoType}

                            {" · "}

                            {aircraft.registration}

                        </p>

                    </section>

                )}


                {/* ENRICHMENT ERROR */}

                {detailsError && (

                    <p
                        className="
                            border-b border-neutral-200
                            px-4 py-3 text-xs
                            text-neutral-600
                        "
                    >
                        {detailsError}.
                        {" "}
                        Live telemetry is still available.
                    </p>

                )}


                {/* ================================= */}
                {/* FLIGHT ROUTE */}
                {/* ================================= */}

                <section
                    className="
                        border-b border-neutral-200
                        px-4 py-4
                    "
                >

                    {detailsLoading ? (

                        <p className="text-xs text-neutral-500">
                            Loading flight route...
                        </p>

                    ) : route ? (

                        <>

                            <div
                                className="
                                    grid
                                    grid-cols-[1fr_48px_1fr]
                                    items-center gap-2
                                "
                            >

                                {/* DEPARTURE */}

                                <div>

                                    <p
                                        className="
                                            text-[10px]
                                            uppercase
                                            text-neutral-500
                                        "
                                    >
                                        Reported departure
                                    </p>

                                    <p className="mt-1 text-3xl font-semibold">
                                        {route.origin.iataCode}
                                    </p>

                                    <p className="mt-1 text-xs text-neutral-600">
                                        {route.origin.municipality}
                                    </p>

                                </div>


                                {/* ROUTE ICON */}

                                <div
                                    className="
                                        flex flex-col
                                        items-center
                                        gap-2 text-neutral-500
                                    "
                                >

                                    <AircraftIcon
                                        className="h-5 w-5 rotate-90"
                                    />

                                    <span
                                        className="
                                            w-full border-t
                                            border-dashed
                                            border-neutral-400
                                        "
                                    />

                                </div>


                                {/* DESTINATION */}

                                <div className="text-right">

                                    <p
                                        className="
                                            text-[10px]
                                            uppercase
                                            text-neutral-500
                                        "
                                    >
                                        Reported destination
                                    </p>

                                    <p className="mt-1 text-3xl font-semibold">
                                        {route.destination.iataCode}
                                    </p>

                                    <p className="mt-1 text-xs text-neutral-600">
                                        {route.destination.municipality}
                                    </p>

                                </div>

                            </div>


                            {/* AIRPORT NAMES */}

                            <div
                                className="
                                    mt-4 grid grid-cols-2
                                    gap-4 text-[11px]
                                    leading-relaxed text-neutral-500
                                "
                            >

                                <p>
                                    {route.origin.name}
                                </p>

                                <p className="text-right">
                                    {route.destination.name}
                                </p>

                            </div>

                        </>

                    ) : (

                        <div>

                            <p className="text-xs font-medium">
                                Flight route unavailable
                            </p>

                            <p
                                className="
                                    mt-1 text-[11px]
                                    leading-relaxed
                                    text-neutral-500
                                "
                            >
                                No route information is currently
                                available for this callsign.
                            </p>

                        </div>

                    )}


                    {route && !detailsLoading && (
                        <RouteConsistency
                            flight={flight}
                            route={route}
                            observationAge={observationAge}
                        />
                    )}

                    {/* TRAJECTORY LEGEND */}

                    <TrajectoryLegend
                        hasRoute={route !== null}
                    />

                </section>


                {/* ================================= */}
                {/* AIRCRAFT STATUS */}
                {/* ================================= */}

                <div
                    className="
                        flex items-center
                        justify-between
                        border-b border-neutral-200
                        px-4 py-3 text-xs
                    "
                >

                    <span className="font-medium">

                        {flight.onGround
                            ? "On ground"
                            : "Airborne"}

                    </span>

                    <span
                        className={`font-medium ${freshnessColor}`}
                    >
                        {freshness}
                    </span>

                </div>


                {/* ================================= */}
                {/* LIVE MEASUREMENTS */}
                {/* ================================= */}

                <section
                    className="
                        grid grid-cols-2
                        gap-x-4 gap-y-5
                        border-b border-neutral-200
                        px-4 py-5
                    "
                >

                    <Measurement
                        label="Barometric altitude"
                        value={formatMeasurement(
                            flight.baroAltitudeMeters,
                            1 / 0.3048,
                            "ft"
                        )}
                    />

                    <Measurement
                        label="Ground speed"
                        value={formatMeasurement(
                            flight.velocityMps,
                            3600 / 1852,
                            "kt"
                        )}
                    />

                    <Measurement
                        label="True track"
                        value={formatMeasurement(
                            flight.trueTrackDegrees,
                            1,
                            "°",
                            1
                        )}
                    />

                    <Measurement
                        label="Vertical rate"
                        value={formatMeasurement(
                            flight.verticalRateMps,
                            60 / 0.3048,
                            "ft/min"
                        )}
                    />

                </section>


                {/* ================================= */}
                {/* ADDITIONAL AIRCRAFT DETAILS */}
                {/* ================================= */}

                <section className="px-4 py-3">

                    <h3
                        className="
                            mb-2 text-xs
                            font-semibold
                            text-neutral-700
                        "
                    >
                        Aircraft data
                    </h3>

                    <DetailRow
                        label="Registration"
                        value={
                            aircraft?.registration ?? "—"
                        }
                    />

                    <DetailRow
                        label="Aircraft type"
                        value={
                            aircraft?.icaoType ?? "—"
                        }
                    />

                    <DetailRow
                        label="Registered operator"
                        value={
                            aircraft?.registeredOwner ?? "—"
                        }
                    />

                    <DetailRow
                        label="Aircraft origin country"
                        value={
                            flight.originCountry ?? "—"
                        }
                    />

                    <DetailRow
                        label="Geometric altitude"
                        value={formatMeasurement(
                            flight.geoAltitudeMeters,
                            1 / 0.3048,
                            "ft"
                        )}
                    />

                    <DetailRow
                        label="Latitude"
                        value={
                            `${flight.latitude.toFixed(6)}°`
                        }
                    />

                    <DetailRow
                        label="Longitude"
                        value={
                            `${flight.longitude.toFixed(6)}°`
                        }
                    />

                    <DetailRow
                        label="Squawk"
                        value={flight.squawk ?? "—"}
                    />

                    <DetailRow
                        label="Telemetry source"
                        value={
                            flight.provider === "adsblol"
                                ? "ADSB.lol"
                                : flight.provider === "opensky"
                                    ? "OpenSky"
                                    : "Unknown"
                        }
                    />

                    <DetailRow
                        label="Position age"
                        value={
                            observationAge === null
                                ? "Unavailable"
                                : observationAge < 0
                                    ? "Clock mismatch"
                                    : `${Math.floor(observationAge)} s`
                        }
                    />

                </section>


                {/* ================================= */}
                {/* DATA SOURCES */}
                {/* ================================= */}

                <footer
                    className="
                        border-t border-neutral-200
                        bg-neutral-100 px-4 py-3
                        text-[10px]
                        leading-relaxed
                        text-neutral-500
                    "
                >

                    <p>

                        Live telemetry from OpenSky or ADSB.lol.

                        {" "}

                        Aircraft metadata and airport
                        information from{" "}

                        <a
                            href="https://www.adsbdb.com/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline"
                        >
                            ADSBDB
                        </a>.

                    </p>

                    <p className="mt-2">

                        Recorded trajectories connect received
                        observations. Remaining routes are
                        estimates, not verified flight plans.

                        {" "}

                        Aircraft positions may be extrapolated
                        between observations.

                    </p>

                </footer>

            </div>

        </aside>
    );
}
