"use client";

import {
    Suspense,
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";

import {
    Canvas,
    useThree,
} from "@react-three/fiber";

import {
    PerspectiveCamera,
    Vector3,
} from "three";

import GlobeScene from "./GlobeScene";

import CameraControlBridge, {
    type CameraFocusRequest,
} from "./CameraControlBridge";

import CameraControlPanel from "./CameraControlPanel";
import FlightInformationPanel from "./FlightInformationPanel";
import FlightSearch from "./FlightSearch";

import type {
    AircraftTrackingPosition,
} from "./AircraftLayer";

import type { Flight } from "@/lib/flight";

import type {
    AircraftDetails,
} from "@/lib/aircraft-details";

import { RENDER_CONFIG } from "@/lib/render-config";


// ==========================================
// CONFIGURATION
// ==========================================

const CAMERA_CONFIG = RENDER_CONFIG.camera;
const SCENE_CONFIG = RENDER_CONFIG.scene;

const STATS_POLL_INTERVAL = 10_000;
const STATS_REQUEST_TIMEOUT = 8_000;


// ==========================================
// INITIAL CAMERA VIEW
// ==========================================

const INITIAL_CAMERA_LATITUDE = 50;
const INITIAL_CAMERA_LONGITUDE = 10;
const INITIAL_CAMERA_DISTANCE = 13.5;

const MOBILE_BREAKPOINT = 640;
const MOBILE_CAMERA_DISTANCE = 20;
const MOBILE_CAMERA_FOV = 60;

const latitudeRadians =
    INITIAL_CAMERA_LATITUDE * Math.PI / 180;

const longitudeRadians =
    INITIAL_CAMERA_LONGITUDE * Math.PI / 180;

const INITIAL_CAMERA_POSITION: [
    number,
    number,
    number
] = [
    INITIAL_CAMERA_DISTANCE *
        Math.cos(latitudeRadians) *
        Math.sin(longitudeRadians),

    INITIAL_CAMERA_DISTANCE *
        Math.sin(latitudeRadians),

    INITIAL_CAMERA_DISTANCE *
        Math.cos(latitudeRadians) *
        Math.cos(longitudeRadians),
];


// ==========================================
// TYPES
// ==========================================

interface EnrichmentState {
    key: string;
    details: AircraftDetails | null;
    error: string | null;
}

interface SnapshotStats {
    snapshotTime: number;
    aircraftCount: number;
    snapshotAgeSeconds: number;
    ttlSeconds: number;
    receivedAt: number;
}


// ==========================================
// RESPONSIVE CAMERA PROJECTION
// ==========================================

function ResponsiveCameraProjection() {

    const camera = useThree(
        state => state.camera
    );

    const width = useThree(
        state => state.size.width
    );

    useEffect(() => {

        if (!(camera instanceof PerspectiveCamera)) {
            return;
        }

        const nextFov =
            width < MOBILE_BREAKPOINT
                ? MOBILE_CAMERA_FOV
                : CAMERA_CONFIG.fov;

        if (camera.fov !== nextFov) {

            camera.fov = nextFov;

            camera.updateProjectionMatrix();

        }

    }, [camera, width]);

    return null;
}


// ==========================================
// RADAR ICON
// ==========================================

function RadarIcon() {

    return (
        <svg
            viewBox="0 0 24 24"
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            aria-hidden="true"
        >
            <circle cx="12" cy="12" r="9" />

            <circle cx="12" cy="12" r="5" />

            <path d="M12 12 19 5" />

            <path d="
                M3 12h2
                m14 0h2
                M12 3v2
                m0 14v2
            " />

            <circle
                cx="12"
                cy="12"
                r="1"
                fill="currentColor"
            />
        </svg>
    );
}


// ==========================================
// TELEMETRY HEADER
// ==========================================

function TelemetryHeader() {

    const [stats, setStats] =
        useState<SnapshotStats | null>(null);

    const [connectionState, setConnectionState] =
        useState<"loading" | "ok" | "error">(
            "loading"
        );

    const [now, setNow] = useState(0);


    // ======================================
    // POLL REDIS STATISTICS API
    // ======================================

    useEffect(() => {

        const controller = new AbortController();

        let timer: ReturnType<typeof setTimeout>;

        const clock = setInterval(
            () => setNow(Date.now()),
            1000
        );

        async function poll() {

            try {

                const response = await fetch(
                    "/api/stats",
                    {
                        cache: "no-store",

                        signal: AbortSignal.any([
                            controller.signal,

                            AbortSignal.timeout(
                                STATS_REQUEST_TIMEOUT
                            ),
                        ]),
                    }
                );

                if (!response.ok) {
                    throw new Error(
                        "Snapshot unavailable"
                    );
                }

                const data = await response.json();

                if (
                    data.success !== true ||

                    !Number.isFinite(
                        data.snapshotTime
                    ) ||

                    !Number.isFinite(
                        data.aircraftCount
                    ) ||

                    data.aircraftCount < 0 ||

                    !Number.isFinite(
                        data.snapshotAgeSeconds
                    ) ||

                    data.snapshotAgeSeconds < 0 ||

                    !Number.isFinite(
                        data.ttlSeconds
                    ) ||

                    data.ttlSeconds <= 0
                ) {
                    throw new Error(
                        "Invalid snapshot statistics"
                    );
                }

                if (controller.signal.aborted) {
                    return;
                }

                const receivedAt = Date.now();

                setNow(receivedAt);

                setStats({
                    snapshotTime:
                        data.snapshotTime,

                    aircraftCount:
                        data.aircraftCount,

                    snapshotAgeSeconds:
                        data.snapshotAgeSeconds,

                    ttlSeconds:
                        data.ttlSeconds,

                    receivedAt,
                });

                setConnectionState("ok");

            } catch {

                if (!controller.signal.aborted) {
                    setConnectionState("error");
                }

            } finally {

                if (!controller.signal.aborted) {

                    timer = setTimeout(
                        poll,
                        STATS_POLL_INTERVAL
                    );

                }

            }

        }

        void poll();

        return () => {

            controller.abort();

            clearTimeout(timer);

            clearInterval(clock);

        };

    }, []);


    // ======================================
    // SNAPSHOT FRESHNESS
    // ======================================

    const elapsed = stats

        ? Math.max(
            0,
            (now - stats.receivedAt) / 1000
        )

        : 0;

    const age = stats

        ? Math.floor(
            stats.snapshotAgeSeconds + elapsed
        )

        : null;

    const expired =
        stats !== null &&
        elapsed >= stats.ttlSeconds;

    const healthy =
        connectionState === "ok" &&
        !expired &&
        age !== null &&
        age < 180;

    const status =
        connectionState === "loading"

            ? "Connecting"

            : healthy

                ? "Live snapshot"

                : "Feed unavailable";


    // ======================================
    // RENDER HEADERS
    // ======================================

    return (
        <>

            {/* ================================= */}
            {/* MOBILE HEADER */}
            {/* ================================= */}

            <header
                className="
                    relative z-30
                    flex shrink-0
                    items-center justify-between
                    gap-3
                    border-b border-slate-200
                    bg-white
                    px-3 py-2.5
                    sm:hidden
                "
            >

                {/* MOBILE BRANDING */}

                <div className="flex min-w-0 items-center gap-2">

                    <div
                        className="
                            grid h-8 w-8
                            shrink-0 place-items-center
                            rounded-md
                            bg-blue-50
                            text-[#164e9b]
                        "
                    >
                        <RadarIcon />
                    </div>

                    <h1
                        className="
                            truncate text-base
                            font-semibold tracking-tight
                            text-slate-800
                        "
                    >
                        Airspace
                    </h1>

                </div>


                {/* MOBILE TELEMETRY */}

                <div className="shrink-0 text-right">

                    <div
                        role="status"
                        className={`
                            flex items-center
                            justify-end gap-1.5
                            text-[11px] font-medium
                            ${
                                healthy
                                    ? "text-green-700"
                                    : "text-slate-500"
                            }
                        `}
                    >

                        <span
                            className={`
                                h-1.5 w-1.5
                                rounded-full
                                ${
                                    healthy
                                        ? "bg-green-600"
                                        : "bg-slate-400"
                                }
                            `}
                        />

                        {connectionState === "loading"

                            ? "Connecting"

                            : healthy

                                ? "Live snapshot"

                                : "Unavailable"}

                    </div>

                    <p
                        className="
                            mt-0.5 text-[10px]
                            tabular-nums text-slate-600
                        "
                    >

                        {stats

                            ? `${healthy ? "" : "Last: "}${stats.aircraftCount.toLocaleString("en-US")} aircraft`

                            : "— aircraft"}

                        {age !== null && ` · ${age}s`}

                    </p>

                </div>

            </header>


            {/* ================================= */}
            {/* DESKTOP HEADER */}
            {/* ================================= */}

            <header
                className="
                    relative z-30
                    hidden shrink-0 flex-wrap
                    items-center justify-between
                    gap-x-5 gap-y-3
                    border-b border-slate-300
                    bg-white
                    px-4 py-3
                    sm:flex sm:px-6
                "
            >

                {/* DESKTOP BRANDING */}

                <div className="flex items-center gap-3">

                    <div
                        className="
                            grid h-10 w-10
                            place-items-center
                            rounded-lg
                            border border-blue-100
                            bg-blue-50
                            text-blue-800
                        "
                    >
                        <RadarIcon />
                    </div>

                    <div>

                        <h1
                            className="
                                text-lg font-semibold
                                tracking-tight
                                text-slate-800
                            "
                        >
                            Airspace
                        </h1>

                        <p className="text-xs text-slate-600">
                            Global flight tracker
                        </p>

                    </div>

                </div>


                {/* DESKTOP TELEMETRY */}

                <div
                    className="
                        flex flex-wrap items-center
                        gap-x-5 gap-y-2
                        text-xs tabular-nums
                    "
                >

                    <div>

                        <p className="text-slate-600">

                            {healthy

                                ? "Aircraft in snapshot"

                                : "Last aircraft count"}

                        </p>

                        <p
                            className="
                                text-sm font-semibold
                                text-slate-800
                            "
                        >

                            {stats

                                ? stats.aircraftCount.toLocaleString("en-US")

                                : "—"}

                        </p>

                    </div>


                    {/* SNAPSHOT AGE */}

                    <div
                        className="
                            border-l border-slate-200
                            pl-4
                        "
                    >

                        <p className="text-slate-600">
                            Snapshot age
                        </p>

                        <p
                            className="
                                text-sm font-semibold
                                text-slate-800
                            "
                        >

                            {age === null

                                ? "—"

                                : `${age} s`}

                        </p>

                    </div>


                    {/* CONNECTION STATUS */}

                    <span
                        role="status"
                        className={`
                            inline-flex items-center
                            gap-2 rounded-md border
                            px-2.5 py-1.5 font-medium
                            ${
                                healthy

                                    ? "border-green-200 bg-green-50 text-green-800"

                                    : "border-slate-200 bg-slate-50 text-slate-700"
                            }
                        `}
                    >

                        <span
                            className={`
                                h-2 w-2 rounded-full
                                ${
                                    healthy

                                        ? "bg-green-600"

                                        : "bg-slate-400"
                                }
                            `}
                        />

                        {status}

                    </span>

                </div>

            </header>

        </>
    );

}


// ==========================================
// MAIN GLOBE CANVAS
// ==========================================

export default function GlobeCanvas() {


    // ======================================
    // SELECTED AIRCRAFT
    // ======================================

    const [selectedAircraft, setSelectedAircraft] =
        useState<Flight | null>(null);

    const [isFollowing, setIsFollowing] =
        useState(false);

    const trackingPositionRef =
        useRef<AircraftTrackingPosition>({
            icao24: null,
            position: new Vector3(),
        });


    // ======================================
    // CAMERA FOCUS REQUEST
    // ======================================

    const [focusRequest, setFocusRequest] =
        useState<CameraFocusRequest | null>(null);

    const focusRequestId = useRef(0);


    // ======================================
    // AIRCRAFT ENRICHMENT
    // ======================================

    const [enrichment, setEnrichment] =
        useState<EnrichmentState | null>(null);

    const selectedIcao24 =
        selectedAircraft?.icao24.toUpperCase() ??
        null;

    const selectedCallsign =
        selectedAircraft?.callsign?.trim().toUpperCase() ??
        "";

    const selectionKey = selectedIcao24

        ? `${selectedIcao24}:${selectedCallsign}`

        : null;

    const activeEnrichment =
        enrichment?.key === selectionKey

            ? enrichment

            : null;

    const aircraftDetails =
        activeEnrichment?.details ?? null;

    const detailsLoading =
        selectionKey !== null &&
        activeEnrichment === null;

    const detailsError =
        activeEnrichment?.error ?? null;


    // ======================================
    // FETCH AIRCRAFT DETAILS
    // ======================================

    useEffect(() => {

        if (!selectedIcao24 || !selectionKey) {
            return;
        }

        const controller = new AbortController();

        async function fetchAircraftDetails() {

            try {

                const params = new URLSearchParams({

                    icao24: selectedIcao24!,

                    callsign: selectedCallsign,

                });

                const response = await fetch(
                    `/api/aircraft/details?${params}`,
                    {
                        signal: controller.signal,
                        cache: "no-store",
                    }
                );

                if (!response.ok) {

                    throw new Error(
                        "Aircraft information unavailable"
                    );

                }

                const result = await response.json();

                if (!result.success) {

                    throw new Error(
                        "Aircraft details request failed"
                    );

                }

                if (controller.signal.aborted) {
                    return;
                }

                setEnrichment({
                    key: selectionKey!,
                    details: result.data,
                    error: null,
                });

            } catch (error) {

                if (controller.signal.aborted) {
                    return;
                }

                setEnrichment({

                    key: selectionKey!,

                    details: null,

                    error:

                        error instanceof Error

                            ? error.message

                            : "Aircraft information unavailable",

                });

            }

        }

        void fetchAircraftDetails();

        return () => {
            controller.abort();
        };

    }, [
        selectedIcao24,
        selectedCallsign,
        selectionKey,
    ]);


    // ======================================
    // SELECT AIRCRAFT FROM GLOBE
    // ======================================

    const handleAircraftSelect = useCallback(

        (flight: Flight) => {

            setSelectedAircraft(flight);

            setIsFollowing(false);

            setFocusRequest(null);

        },

        []

    );


    // ======================================
    // SELECT AIRCRAFT FROM SEARCH
    // ======================================

    const handleSearchSelect = useCallback(

        (flight: Flight) => {

            setIsFollowing(false);

            setSelectedAircraft(flight);

            focusRequestId.current += 1;

            setFocusRequest({

                id: focusRequestId.current,

                aircraftId: flight.icao24,

                latitude: flight.latitude,

                longitude: flight.longitude,

            });

        },

        []

    );


    // ======================================
    // FOLLOW MODE
    // ======================================

    const stopFollowing = useCallback(() => {

        setIsFollowing(false);

        setFocusRequest(null);

    }, []);


    const toggleFollowing = useCallback(() => {

        if (isFollowing) {

            stopFollowing();

            return;

        }

        if (!selectedAircraft) {
            return;
        }

        setIsFollowing(true);

        focusRequestId.current += 1;

        setFocusRequest({

            id: focusRequestId.current,

            aircraftId: selectedAircraft.icao24,

            latitude: selectedAircraft.latitude,

            longitude: selectedAircraft.longitude,

            preserveDistance: true,

        });

    }, [
        isFollowing,
        selectedAircraft,
        stopFollowing,
    ]);


    // ======================================
    // UPDATE SELECTED AIRCRAFT
    // ======================================

    const handleAircraftUpdate = useCallback(

        (flight: Flight) => {

            setSelectedAircraft(previous => {

                if (
                    !previous ||
                    previous.icao24 !== flight.icao24
                ) {
                    return previous;
                }

                const previousTime =
                    previous.timePosition ??
                    previous.lastContact ??
                    -Infinity;

                const incomingTime =
                    flight.timePosition ??
                    flight.lastContact ??
                    -Infinity;

                if (incomingTime < previousTime) {
                    return previous;
                }

                return flight;

            });

        },

        []

    );


    // ======================================
    // CLEAR SELECTION
    // ======================================

    const clearSelection = useCallback(() => {

        setSelectedAircraft(null);

        setIsFollowing(false);

        setEnrichment(null);

        setFocusRequest(null);

    }, []);


    // ======================================
    // RENDER
    // ======================================

    return (

        <div
            className="
                flex h-dvh w-full
                flex-col overflow-hidden
                bg-slate-200
            "
        >

            <TelemetryHeader />


            {/* GLOBE WORKSPACE */}

            <div
                className="
                    relative min-h-0 flex-1
                    overflow-hidden
                    bg-slate-200
                "
            >

                {/* THREE.JS CANVAS */}

                <Canvas

                    camera={{
                        position: INITIAL_CAMERA_POSITION,
                        fov: CAMERA_CONFIG.fov,
                        near: CAMERA_CONFIG.near,
                        far: CAMERA_CONFIG.far,
                    }}

                    dpr={[1, 2]}

                    className="h-full w-full touch-none"

                    onCreated={({ camera, size }) => {

                        if (
                            size.width < MOBILE_BREAKPOINT &&
                            camera instanceof PerspectiveCamera
                        ) {

                            camera.position
                                .normalize()
                                .multiplyScalar(
                                    MOBILE_CAMERA_DISTANCE
                                );

                            camera.fov =
                                MOBILE_CAMERA_FOV;

                            camera.lookAt(0, 0, 0);

                            camera.updateProjectionMatrix();

                        }

                    }}

                    onPointerMissed={clearSelection}

                >

                    <ResponsiveCameraProjection />

                    <color
                        attach="background"
                        args={[
                            SCENE_CONFIG.backgroundColor,
                        ]}
                    />

                    <Suspense fallback={null}>

                        <GlobeScene

                            trackingPositionRef={
                                trackingPositionRef
                            }

                            selectedAircraftId={
                                selectedAircraft?.icao24 ?? null
                            }

                            selectedRoute={
                                aircraftDetails?.route ?? null
                            }

                            onAircraftSelect={
                                handleAircraftSelect
                            }

                            onAircraftUpdate={
                                handleAircraftUpdate
                            }

                        />


                        <CameraControlBridge

                            focusRequest={focusRequest}

                            trackingPositionRef={
                                trackingPositionRef
                            }

                            followAircraftId={
                                isFollowing

                                    ? selectedAircraft?.icao24 ?? null

                                    : null
                            }

                            onStopFollowing={
                                stopFollowing
                            }

                        />

                    </Suspense>

                </Canvas>


                {/* GLOBAL FLIGHT SEARCH */}

                <FlightSearch
                    onAircraftSelect={handleSearchSelect}
                />


                {/* AIRCRAFT INFORMATION */}

                {selectedAircraft && (

                    <FlightInformationPanel

                        key={selectedAircraft.icao24}

                        flight={selectedAircraft}

                        details={aircraftDetails}

                        detailsLoading={detailsLoading}

                        detailsError={detailsError}

                        onClose={clearSelection}

                        isFollowing={isFollowing}

                        onToggleFollowing={toggleFollowing}

                    />

                )}


                {/* MAP ATTRIBUTION */}

                {process.env.NEXT_PUBLIC_CARTO_API_KEY && (

                    <div
                        className={`
                            absolute bottom-2 left-3 z-40
                            max-w-[calc(100%-1.5rem)]
                            rounded-sm
                            border border-slate-300
                            bg-white
                            px-2 py-1
                            text-[10px] text-slate-600
                            ${
                                selectedAircraft

                                    ? "hidden sm:block"

                                    : "block"
                            }
                        `}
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

                )}


                {/* CAMERA CONTROLS */}

                <div
                    className={
                        selectedAircraft

                            ? "hidden sm:contents"

                            : "contents"
                    }
                >

                    <CameraControlPanel />

                </div>

            </div>

        </div>

    );

}