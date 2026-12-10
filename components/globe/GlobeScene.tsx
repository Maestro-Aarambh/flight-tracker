"use client";

import {
    Suspense,
    useCallback,
    useEffect,
    useState,
} from "react";

import Earth from "./Earth";
import AircraftLayer, { type AircraftTrackingPosition } from "./AircraftLayer";
import type { RefObject } from "react";
import CameraController from "./CameraController";
import PerformanceMonitor from "./PerformanceMonitor";
import ViewportController from "./ViewportController";
import FlightRoute from "./FlightRoute";

import {
    useFlights,
    type FlightQuery,
} from "@/hooks/useFlights";

import type { Flight } from "@/lib/flight";

import type {
    FlightRouteDetails,
} from "@/lib/aircraft-details";


// =============================================
// COMPONENT PROPS
// =============================================

interface GlobeSceneProps {
    trackingPositionRef: RefObject<AircraftTrackingPosition>;

    selectedAircraftId: string | null;

    selectedRoute: FlightRouteDetails | null;

    onAircraftSelect: (flight: Flight) => void;

    onAircraftUpdate: (flight: Flight) => void;

}


// =============================================
// INITIAL VIEWPORT
// =============================================

const INITIAL_QUERY: FlightQuery = {

    longitude: 0,

    latitude: 0,

    widthKm: 19607,

    heightKm: 19607,

};


// =============================================
// MAIN GLOBE SCENE
// =============================================

export default function GlobeScene({

    selectedAircraftId,

    selectedRoute,

    onAircraftSelect,

    onAircraftUpdate,
    trackingPositionRef,

}: GlobeSceneProps) {


    // =========================================
    // VIEWPORT STATE
    // =========================================

    const [viewportQuery, setViewportQuery] =

        useState<FlightQuery>(INITIAL_QUERY);


    // =========================================
    // FETCH VIEWPORT AND SELECTED AIRCRAFT
    // =========================================

    const { flights } = useFlights(

        viewportQuery,

        selectedAircraftId

    );


    // =========================================
    // RESOLVE SELECTED AIRCRAFT
    // =========================================

    const selectedFlight =

        selectedAircraftId

            ? flights.find(

                (flight) =>
                    flight.icao24 === selectedAircraftId

            ) ?? null

            : null;


    // =========================================
    // VIEWPORT CHANGE HANDLER
    // =========================================

    const handleViewportChange = useCallback(

        (query: FlightQuery) => {

            setViewportQuery((previous) => {

                // Avoid redundant state updates
                // and unnecessary API requests.

                if (

                    previous.longitude === query.longitude &&

                    previous.latitude === query.latitude &&

                    previous.widthKm === query.widthKm &&

                    previous.heightKm === query.heightKm

                ) {

                    return previous;

                }

                return query;

            });

        },

        []

    );


    // =========================================
    // UPDATE SELECTED AIRCRAFT INFORMATION
    // =========================================

    useEffect(() => {

        if (selectedFlight) {

            onAircraftUpdate(selectedFlight);

        }

    }, [

        selectedFlight,

        onAircraftUpdate,

    ]);


    // =========================================
    // RENDER SCENE
    // =========================================

    return (

        <>

            {/* SCENE LIGHTING */}

            <ambientLight intensity={1.2} />

            <directionalLight
                position={[10, 10, 10]}
                intensity={1.5}
            />


            {/* EARTH */}

            <Earth />


            {/* SELECTED AIRCRAFT TRAJECTORY */}

            {selectedFlight && (

                <FlightRoute
                    key={selectedFlight.icao24}
                    flight={selectedFlight}
                    route={selectedRoute}
                />

            )}


            {/* AIRCRAFT RENDERER */}

            <Suspense fallback={null}>

                <AircraftLayer
                    flights={flights}
                    trackingPositionRef={trackingPositionRef}
                    selectedAircraftId={selectedAircraftId}
                    onAircraftSelect={onAircraftSelect}
                />

            </Suspense>


            {/* CAMERA CONTROLLER */}

            <CameraController />


            {/* VIEWPORT CONTROLLER */}

            <ViewportController
                onViewportChange={handleViewportChange}
            />


            {/* PERFORMANCE MONITOR */}

            {process.env.NEXT_PUBLIC_ENABLE_PERF_MONITOR ===
                "true" && (

                <PerformanceMonitor
                    aircraftCount={flights.length}
                />

            )}

        </>

    );

}
