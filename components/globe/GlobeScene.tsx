"use client";

import {
    Suspense,
    useCallback,
    useState,
} from "react";

import Earth from "./Earth";

import AircraftLayer from "./AircraftLayer";

import CameraController from "./CameraController";

import PerformanceMonitor from "./PerformanceMonitor";

import ViewportController from "./ViewportController";

import { useFlights } from "@/hooks/useFlights";

import type {
    ViewportQuery,
} from "@/lib/viewport-query";


// INITIAL GEOGRAPHIC QUERY

const INITIAL_QUERY: ViewportQuery = {

    longitude: 0,

    latitude: 0,

    widthKm: 19607,

    heightKm: 19607,

};


// GLOBE SCENE

export default function GlobeScene() {


    // DYNAMIC GEOGRAPHIC QUERY

    const [viewportQuery, setViewportQuery] =
        useState<ViewportQuery>(INITIAL_QUERY);


    // FETCH AIRCRAFT FOR CURRENT VIEWPORT

    const {
        flights,
        snapshotTime,
        loading,
        error,
    } = useFlights(viewportQuery);


    // HANDLE CAMERA VIEWPORT CHANGES

    const handleViewportChange = useCallback(

        (query: ViewportQuery) => {

            setViewportQuery(previous => {

                if (

                    previous.latitude === query.latitude &&

                    previous.longitude === query.longitude &&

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


    // SCENE

    return (

        <>

            {/* Background */}

            <color

                attach="background"

                args={["#030407"]}

            />


            {/* Lighting */}

            <ambientLight intensity={1.2} />

            <directionalLight

                position={[10, 10, 10]}

                intensity={1.5}

            />


            {/* Earth */}

            <Earth />


            {/* Aircraft rendering */}

            <Suspense fallback={null}>

                <AircraftLayer flights={flights} />

            </Suspense>


            {/* Camera navigation */}

            <CameraController />


            {/* Geographic viewport tracking */}

            <ViewportController

                onViewportChange={
                    handleViewportChange
                }

            />


            {/* Performance monitoring */}

            {process.env
                .NEXT_PUBLIC_ENABLE_PERF_MONITOR ===
                "true" && (

                <PerformanceMonitor

                    aircraftCount={flights.length}

                />

            )}

        </>

    );

}