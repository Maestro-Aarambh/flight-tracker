"use client";

import { Suspense } from "react";

import Earth from "./Earth";
import AircraftLayer from "./AircraftLayer";
import CameraController from "./CameraController";
import PerformanceMonitor from "./PerformanceMonitor";

import { useFlights } from "@/hooks/useFlights";


export default function GlobeScene() {

    // LIVE AIRCRAFT DATA

    const { flights } = useFlights({
        longitude: 81,
        latitude: 28.5,
        widthKm: 700,
        heightKm: 600,
    });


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


            {/* Digital Earth */}

            <Earth />


            {/* Live aircraft */}

            <Suspense fallback={null}>
                <AircraftLayer flights={flights} />
            </Suspense>


            {/* Adaptive camera controls */}

            <CameraController />


            {/* Development performance monitor */}

            {process.env.NEXT_PUBLIC_ENABLE_PERF_MONITOR === "true" && (
                <PerformanceMonitor
                    aircraftCount={flights.length}
                />
            )}
        </>
    );
}