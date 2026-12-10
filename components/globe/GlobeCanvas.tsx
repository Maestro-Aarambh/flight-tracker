"use client";

import {
    Suspense,
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";

import { Canvas } from "@react-three/fiber";
import { Vector3 } from "three";
import type { AircraftTrackingPosition } from "./AircraftLayer";

import GlobeScene from "./GlobeScene";

import CameraControlBridge, {
    type CameraFocusRequest,
} from "./CameraControlBridge";

import CameraControlPanel from "./CameraControlPanel";

import FlightInformationPanel from "./FlightInformationPanel";

import FlightSearch from "./FlightSearch";

import { RENDER_CONFIG } from "@/lib/render-config";

import type { Flight } from "@/lib/flight";

import type {
    AircraftDetails,
} from "@/lib/aircraft-details";


const CAMERA_CONFIG = RENDER_CONFIG.camera;

const SCENE_CONFIG = RENDER_CONFIG.scene;


interface EnrichmentState {

    key: string;

    details: AircraftDetails | null;

    error: string | null;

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

    const [isFollowing, setIsFollowing] = useState(false);
    const trackingPositionRef = useRef<AircraftTrackingPosition>({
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
        selectedAircraft?.icao24.toUpperCase() ?? null;


    const selectedCallsign =
        selectedAircraft?.callsign?.trim().toUpperCase() ?? "";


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
    // SELECT AIRCRAFT FROM GLOBAL SEARCH
    // ======================================

    const handleSearchSelect = useCallback(

        (flight: Flight) => {

            // Open information panel.
            setIsFollowing(false);
            setSelectedAircraft(flight);


            // Generate a unique focus request.

            focusRequestId.current += 1;


            // Focus the camera on the selected aircraft.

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
        if (!selectedAircraft) return;

        setIsFollowing(true);
        focusRequestId.current += 1;
        setFocusRequest({
            id: focusRequestId.current,
            aircraftId: selectedAircraft.icao24,
            latitude: selectedAircraft.latitude,
            longitude: selectedAircraft.longitude,
            preserveDistance: true,
        });
    }, [isFollowing, selectedAircraft, stopFollowing]);

    // ======================================
    // UPDATE SELECTED AIRCRAFT TELEMETRY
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
                relative h-[100dvh]
                w-full overflow-hidden
            "

            style={{
                backgroundColor:
                    SCENE_CONFIG.backgroundColor,
            }}

        >

            {/* THREE.JS CANVAS */}

            <Canvas

                camera={{

                    position: [0, 0, 15],

                    fov: CAMERA_CONFIG.fov,

                    near: CAMERA_CONFIG.near,

                    far: CAMERA_CONFIG.far,

                }}

                dpr={[1, 2]}

                style={{

                    width: "100%",

                    height: "100%",

                }}

                onPointerMissed={clearSelection}

            >

                <color

                    attach="background"

                    args={[
                        SCENE_CONFIG.backgroundColor,
                    ]}

                />


                <Suspense fallback={null}>


                    {/* GLOBE SCENE */}

                    <GlobeScene
                        trackingPositionRef={trackingPositionRef}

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


                    {/* PROGRAMMATIC CAMERA CONTROL */}

                    <CameraControlBridge

                        focusRequest={focusRequest}
                        trackingPositionRef={trackingPositionRef}
                        followAircraftId={isFollowing ? selectedAircraft?.icao24 ?? null : null}
                        onStopFollowing={stopFollowing}

                    />


                </Suspense>

            </Canvas>


            {/* GLOBAL FLIGHT SEARCH */}

            <FlightSearch

                onAircraftSelect={handleSearchSelect}

            />


            {/* AIRCRAFT INFORMATION PANEL */}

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

                    className="
                        absolute bottom-2 left-3 z-40
                        rounded-sm border border-neutral-300
                        bg-white/90 px-2 py-1
                        text-[10px] text-neutral-600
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

            )}


            {/* CAMERA CONTROLS */}

            {process.env.NEXT_PUBLIC_ENABLE_PERF_MONITOR ===
                "true" && (

                <CameraControlPanel />

            )}

        </div>

    );

}
