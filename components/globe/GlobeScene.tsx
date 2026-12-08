"use client";

import { Suspense, useEffect } from "react";

import Earth from "./Earth";
import AircraftLayer from "./AircraftLayer";
import CameraController from "./CameraController";

import { useFlights } from "@/hooks/useFlights";

export default function GlobeScene() {

    // LIVE AIRCRAFT DATA

    const {
        flights,
        snapshotTime,
        loading,
        error,
    } = useFlights({
        longitude: 81,
        latitude: 28.5,
        widthKm: 700,
        heightKm: 600,
    });


    // DEVELOPMENT LOGGING

    useEffect(() => {
        console.log("Flight snapshot:", snapshotTime);
        console.log("Aircraft count:", flights.length);
        console.log("Loading:", loading);
        console.log("Error:", error);

        console.table(
            flights.map((flight) => ({
                icao24: flight.icao24,
                callsign: flight.callsign,
                latitude: flight.latitude,
                longitude: flight.longitude,
                altitude: flight.baroAltitudeMeters,
                track: flight.trueTrackDegrees,
                velocity: flight.velocityMps,
            }))
        );

    }, [flights, snapshotTime, loading, error]);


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
        </>
    );
}