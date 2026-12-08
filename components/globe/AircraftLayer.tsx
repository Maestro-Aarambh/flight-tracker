"use client";

import {
    useLayoutEffect,
    useMemo,
    useRef,
} from "react";

import { useFrame } from "@react-three/fiber";

import {
    InstancedMesh,
    Object3D,
    DynamicDrawUsage,
    MathUtils,
    PerspectiveCamera,
    Vector3,
} from "three";

import type { Flight } from "@/lib/flight";

import { latLonToCartesian } from "@/lib/geo";
import { getAircraftQuaternion } from "@/lib/orientation";
import { predictAircraftPosition } from "@/lib/dead-reckoning";
import { useAircraftGeometry } from "@/hooks/useAircraftGeometry";
import { RENDER_CONFIG } from "@/lib/render-config";


// INTERFACES

interface AircraftLayerProps {
    flights: Flight[];
}


// CONFIGURATION

const CONFIG = RENDER_CONFIG.aircraft;

const CAMERA_CONFIG = RENDER_CONFIG.camera;


// AIRCRAFT LAYER

export default function AircraftLayer({
    flights,
}: AircraftLayerProps) {

    const meshRef = useRef<InstancedMesh>(null);

    const geometry = useAircraftGeometry();

    // Reusable transformation object
    const dummy = useMemo(
        () => new Object3D(),
        []
    );

    // Reusable camera-space vector
    const cameraSpacePosition = useMemo(
        () => new Vector3(),
        []
    );


    // GPU BUFFER CONFIGURATION

    useLayoutEffect(() => {
        const mesh = meshRef.current;

        if (!mesh) return;

        mesh.instanceMatrix.setUsage(
            DynamicDrawUsage
        );

    }, [geometry]);


    // REAL-TIME RENDERING LOOP

    useFrame(({ camera, size }) => {

        const mesh = meshRef.current;

        if (!mesh) return;

        if (!(camera instanceof PerspectiveCamera)) {
            return;
        }

        if (size.height <= 0) return;

        const currentTimeSeconds = Date.now() / 1000;

        const count = Math.min(
            flights.length,
            CONFIG.maxInstances
        );


        // CAMERA PROJECTION

        const fovRadians = MathUtils.degToRad(
            camera.getEffectiveFOV()
        );

        const projectionFactor =
            2 * Math.tan(fovRadians / 2);


        // ZOOM-DEPENDENT AIRCRAFT SIZE

        const cameraDistance =
            camera.position.length();

        const zoomRatio = MathUtils.clamp(
            (
                CAMERA_CONFIG.maxDistance -
                cameraDistance
            ) /
            (
                CAMERA_CONFIG.maxDistance -
                CAMERA_CONFIG.minDistance
            ),
            0,
            1
        );

        const targetPixelSize = MathUtils.lerp(
            CONFIG.minPixelSize,
            CONFIG.maxPixelSize,
            Math.pow(zoomRatio, 3)
        );


        // UPDATE AIRCRAFT INSTANCES

        for (let i = 0; i < count; i++) {

            const flight = flights[i];


            // DEAD RECKONING

            const predicted = predictAircraftPosition(
                flight,
                currentTimeSeconds
            );


            // DISPLAY ALTITUDE

            const altitude = Math.max(
                predicted.altitude,
                CONFIG.minDisplayAltitudeMeters
            );


            // GEOGRAPHIC POSITION

            const position = latLonToCartesian(
                predicted.latitude,
                predicted.longitude,
                altitude
            );

            dummy.position.set(...position);


            // AIRCRAFT ORIENTATION

            dummy.quaternion.copy(
                getAircraftQuaternion(
                    predicted.latitude,
                    predicted.longitude,
                    flight.trueTrackDegrees ?? 0
                )
            );


            // CAMERA-SPACE POSITION

            cameraSpacePosition
                .copy(dummy.position)
                .applyMatrix4(
                    camera.matrixWorldInverse
                );

            const depth = Math.max(
                -cameraSpacePosition.z,
                camera.near
            );


            // SCREEN-SPACE SCALING

            const visibleHeight =
                depth * projectionFactor;

            const worldScale =
                (targetPixelSize / size.height) *
                visibleHeight;

            const aircraftScale = MathUtils.clamp(
                worldScale,
                CONFIG.minScale,
                CONFIG.maxScale
            );

            dummy.scale.setScalar(aircraftScale);


            // TRANSFORMATION MATRIX

            dummy.updateMatrix();

            mesh.setMatrixAt(
                i,
                dummy.matrix
            );
        }


        // GPU BUFFER UPDATE

        mesh.count = count;

        mesh.instanceMatrix.needsUpdate = true;
    });


    // RENDER

    return (
        <instancedMesh
            ref={meshRef}
            args={[
                geometry,
                undefined,
                CONFIG.maxInstances,
            ]}
            count={0}
            frustumCulled={false}
        >
            <meshBasicMaterial
                color={CONFIG.color}
            />
        </instancedMesh>
    );
}