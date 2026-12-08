"use client";

import { useLayoutEffect, useRef } from "react";

import {
    InstancedMesh,
    Object3D,
} from "three";

import type { Flight } from "@/lib/flight";

import { latLonToCartesian } from "@/lib/geo";
import { getAircraftQuaternion } from "@/lib/orientation";
import { useAircraftGeometry } from "@/hooks/useAircraftGeometry";

interface AircraftLayerProps {
    flights: Flight[];
}

const MAX_AIRCRAFT = 10_000;

const AIRCRAFT_SIZE = 0.045;

const MIN_DISPLAY_ALTITUDE = 50_000;

export default function AircraftLayer({
    flights,
}: AircraftLayerProps) {

    const meshRef = useRef<InstancedMesh>(null);

    const geometry = useAircraftGeometry();

    useLayoutEffect(() => {
        const mesh = meshRef.current;

        if (!mesh) return;

        const dummy = new Object3D();

        const count = Math.min(
            flights.length,
            MAX_AIRCRAFT
        );

        for (let i = 0; i < count; i++) {
            const flight = flights[i];

            // Calculate display altitude
            const altitude = Math.max(
                flight.geoAltitudeMeters ??
                flight.baroAltitudeMeters ??
                0,
                MIN_DISPLAY_ALTITUDE
            );

            // Calculate 3D position
            const position = latLonToCartesian(
                flight.latitude,
                flight.longitude,
                altitude
            );

            dummy.position.set(...position);

            // Calculate geographic orientation
            dummy.quaternion.copy(
    getAircraftQuaternion(
        flight.latitude,
        flight.longitude,
        0
    )
);

            // Apply aircraft size
            dummy.scale.setScalar(AIRCRAFT_SIZE);

            // Compose transformation matrix
            dummy.updateMatrix();

            // Update individual aircraft instance
            mesh.setMatrixAt(i, dummy.matrix);
        }

        mesh.count = count;

        mesh.instanceMatrix.needsUpdate = true;

        mesh.computeBoundingSphere();

    }, [flights, geometry]);

    return (
        <instancedMesh
            ref={meshRef}
            args={[geometry, undefined, MAX_AIRCRAFT]}
            count={0}
        >
            <meshBasicMaterial color="#38d9ff" />
        </instancedMesh>
    );
}