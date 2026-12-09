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
    Matrix4,
} from "three";

import type { Flight } from "@/lib/flight";

import { latLonToCartesian } from "@/lib/geo";

import { getAircraftQuaternion } from "@/lib/orientation";

import {
    getReconciledPosition,
} from "@/lib/flight-reconciliation";

import {
    useAircraftGeometry,
} from "@/hooks/useAircraftGeometry";

import {
    useFlightReconciliation,
} from "@/hooks/useFlightReconciliation";

import { RENDER_CONFIG } from "@/lib/render-config";


// CONFIGURATION

const CONFIG = RENDER_CONFIG.aircraft;

const CAMERA_CONFIG = RENDER_CONFIG.camera;

const DEBUG_MOVEMENT = false;

const DEBUG_INTERVAL_SECONDS = 5;


// INTERFACES

interface AircraftLayerProps {
    flights: Flight[];
}

interface MovementDebugSample {
    icao24: string;
    timestamp: number;
    worldPosition: Vector3;
    screenPosition: Vector3;
    cameraMatrix: Matrix4;
    viewportWidth: number;
    viewportHeight: number;
}


// AIRCRAFT LAYER

export default function AircraftLayer({
    flights,
}: AircraftLayerProps) {


    // GPU INSTANCED MESH

    const meshRef =
        useRef<InstancedMesh>(null);


    // AIRCRAFT MODEL GEOMETRY

    const geometry =
        useAircraftGeometry();


    // PERSISTENT RECONCILIATION STATE

    const aircraftMapRef =
        useFlightReconciliation(flights);


    // MOVEMENT DEBUGGING STATE

    const debugAircraftIdRef =
        useRef<string | null>(null);

    const movementDebugRef =
        useRef<MovementDebugSample | null>(null);


    // REUSABLE THREE.JS OBJECTS

    const dummy = useMemo(
        () => new Object3D(),
        []
    );

    const cameraSpacePosition = useMemo(
        () => new Vector3(),
        []
    );

    const debugMatrix = useMemo(
        () => new Matrix4(),
        []
    );

    const debugCameraMatrix = useMemo(
        () => new Matrix4(),
        []
    );


    // CONFIGURE INSTANCE MATRIX BUFFER

    useLayoutEffect(() => {

        const mesh = meshRef.current;

        if (!mesh) return;

        mesh.instanceMatrix.setUsage(
            DynamicDrawUsage
        );

    }, [geometry]);


    // RENDERING LOOP

    useFrame(({ camera, size }) => {

        const mesh = meshRef.current;

        if (!mesh) return;

        if (!(camera instanceof PerspectiveCamera)) {
            return;
        }

        if (size.height <= 0 || size.width <= 0) {
            return;
        }


        // CURRENT TIME

        const currentTimeSeconds =
            Date.now() / 1000;


        // CURRENT RECONCILIATION MAP

        const aircraftMap =
            aircraftMapRef.current;


        // UPDATE CAMERA WORLD MATRIX

        camera.updateMatrixWorld();


        // CAMERA PROJECTION PARAMETERS

        const fovRadians =
            MathUtils.degToRad(
                camera.getEffectiveFOV()
            );

        const projectionFactor =
            2 * Math.tan(fovRadians / 2);


        // CAMERA DISTANCE

        const cameraDistance =
            camera.position.length();


        // NORMALIZED ZOOM RATIO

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


        // TARGET AIRCRAFT SCREEN SIZE

        const targetPixelSize =
            MathUtils.lerp(

                CONFIG.minPixelSize,

                CONFIG.maxPixelSize,

                Math.pow(zoomRatio, 3)

            );


        // RESET DEBUG TARGET IF AIRCRAFT DISAPPEARS

        if (
            DEBUG_MOVEMENT &&
            debugAircraftIdRef.current !== null &&
            !aircraftMap.has(debugAircraftIdRef.current)
        ) {

            debugAircraftIdRef.current = null;

            movementDebugRef.current = null;

        }


        // AIRCRAFT INSTANCE INDEX

        let instanceIndex = 0;


        // PROCESS RECONCILED AIRCRAFT

        for (const aircraft of aircraftMap.values()) {


            // PREVENT EXCEEDING INSTANCE CAPACITY

            if (
                instanceIndex >=
                CONFIG.maxInstances
            ) {
                break;
            }


            const flight = aircraft.flight;


            // CALCULATE SMOOTH DISPLAY POSITION

            const predicted =
                getReconciledPosition(

                    aircraft,

                    currentTimeSeconds

                );


            // DISPLAY ALTITUDE

            const altitude = Math.max(

                predicted.altitude,

                CONFIG.minDisplayAltitudeMeters

            );


            // GEOGRAPHIC TO CARTESIAN CONVERSION

            const position =
                latLonToCartesian(

                    predicted.latitude,

                    predicted.longitude,

                    altitude

                );

            dummy.position.set(
                ...position
            );


            // AIRCRAFT ORIENTATION

            dummy.quaternion.copy(

                getAircraftQuaternion(

                    predicted.latitude,

                    predicted.longitude,

                    flight.trueTrackDegrees ?? 0

                )

            );


            // CAMERA SPACE POSITION

            cameraSpacePosition
                .copy(dummy.position)
                .applyMatrix4(
                    camera.matrixWorldInverse
                );


            // CAMERA SPACE DEPTH

            const depth = Math.max(

                -cameraSpacePosition.z,

                camera.near

            );


            // VISIBLE HEIGHT AT AIRCRAFT DEPTH

            const visibleHeight =
                depth * projectionFactor;


            // SCREEN SPACE SCALING

            const worldScale =

                (
                    targetPixelSize /
                    size.height
                ) *

                visibleHeight;


            const aircraftScale =
                MathUtils.clamp(

                    worldScale,

                    CONFIG.minScale,

                    CONFIG.maxScale

                );


            dummy.scale.setScalar(
                aircraftScale
            );


            // UPDATE INSTANCE TRANSFORMATION

            dummy.updateMatrix();

            mesh.setMatrixAt(

                instanceIndex,

                dummy.matrix

            );


            // ==========================================
            // TEMPORARY MOVEMENT VERIFICATION
            // ==========================================

            if (DEBUG_MOVEMENT) {


                // AUTOMATICALLY SELECT AN AIRBORNE AIRCRAFT

                if (
                    debugAircraftIdRef.current === null &&

                    !flight.onGround &&

                    flight.velocityMps !== null &&

                    flight.velocityMps > 0 &&

                    flight.trueTrackDegrees !== null &&

                    flight.timePosition !== null &&

                    currentTimeSeconds -
                    flight.timePosition < 60
                ) {

                    debugAircraftIdRef.current =
                        flight.icao24;

                    console.log(
                        "[Movement Debug] Selected aircraft:",
                        flight.callsign,
                        flight.icao24
                    );

                }


                // TRACK THE SAME AIRCRAFT

                if (
                    flight.icao24 ===
                    debugAircraftIdRef.current
                ) {

                    const previous =
                        movementDebugRef.current;


                    // SAMPLE EVERY FIVE SECONDS

                    if (
                        !previous ||

                        currentTimeSeconds -
                        previous.timestamp >=
                        DEBUG_INTERVAL_SECONDS
                    ) {


                        // READ ACTUAL INSTANCE MATRIX

                        mesh.getMatrixAt(

                            instanceIndex,

                            debugMatrix

                        );


                        // UPDATE WORLD TRANSFORMATION

                        mesh.updateWorldMatrix(
                            true,
                            false
                        );


                        // EXTRACT WORLD POSITION

                        const worldPosition =
                            new Vector3()

                                .setFromMatrixPosition(
                                    debugMatrix
                                )

                                .applyMatrix4(
                                    mesh.matrixWorld
                                );


                        // PROJECT INTO SCREEN SPACE

                        const projectedPosition =
                            worldPosition

                                .clone()

                                .project(camera);


                        const insideViewport =

                            projectedPosition.x >= -1 &&

                            projectedPosition.x <= 1 &&

                            projectedPosition.y >= -1 &&

                            projectedPosition.y <= 1 &&

                            projectedPosition.z >= -1 &&

                            projectedPosition.z <= 1;


                        // CONVERT NDC TO CSS PIXELS

                        const screenPosition =
                            new Vector3(

                                (
                                    projectedPosition.x + 1
                                ) *
                                size.width / 2,

                                (
                                    1 - projectedPosition.y
                                ) *
                                size.height / 2,

                                0

                            );


                        // CAPTURE CAMERA TRANSFORMATION

                        debugCameraMatrix.multiplyMatrices(

                            camera.projectionMatrix,

                            camera.matrixWorldInverse

                        );


                        // COMPARE WITH PREVIOUS SAMPLE

                        if (
                            previous &&
                            previous.icao24 === flight.icao24
                        ) {


                            // WORLD DISPLACEMENT

                            const worldDisplacement =
                                worldPosition.distanceTo(

                                    previous.worldPosition

                                );


                            // SCREEN DISPLACEMENT

                            const screenDisplacement =
                                screenPosition.distanceTo(

                                    previous.screenPosition

                                );


                            // CHECK WHETHER CAMERA MOVED

                            const cameraChanged =
                                debugCameraMatrix.elements.some(

                                    (value, index) =>

                                        Math.abs(

                                            value -

                                            previous.cameraMatrix
                                                .elements[index]

                                        ) > 0.000001

                                );


                            const viewportChanged =

                                previous.viewportWidth !==
                                    size.width ||

                                previous.viewportHeight !==
                                    size.height;


                            // DEBUG REPORT

                            console.groupCollapsed(

                                `[Movement Debug] ${
                                    flight.callsign ??
                                    flight.icao24
                                } | ${
                                    screenDisplacement.toFixed(3)
                                } px`

                            );


                            console.table({

                                icao24:
                                    flight.icao24,

                                callsign:
                                    flight.callsign,

                                elapsedSeconds:
                                    (
                                        currentTimeSeconds -
                                        previous.timestamp
                                    ).toFixed(3),

                                aircraftCount:
                                    aircraftMap.size,

                                onGround:
                                    flight.onGround,

                                velocityMps:
                                    flight.velocityMps,

                                trueTrackDegrees:
                                    flight.trueTrackDegrees,

                                snapshotTime:
                                    flight.snapshotTime,

                                timePosition:
                                    flight.timePosition,

                                positionAgeSeconds:
                                    flight.timePosition === null

                                        ? null

                                        : (
                                            currentTimeSeconds -
                                            flight.timePosition
                                        ).toFixed(3),

                                predictedLatitude:
                                    predicted.latitude,

                                predictedLongitude:
                                    predicted.longitude,

                                correctionLatitude:
                                    aircraft.correctionOffset
                                        .latitude,

                                correctionLongitude:
                                    aircraft.correctionOffset
                                        .longitude,

                                correctionAgeSeconds:
                                    (
                                        currentTimeSeconds -
                                        aircraft.correctionStartedAt
                                    ).toFixed(3),

                                worldDisplacement:
                                    worldDisplacement
                                        .toFixed(8),

                                screenDisplacementPx:
                                    screenDisplacement
                                        .toFixed(4),

                                worldX:
                                    worldPosition.x,

                                worldY:
                                    worldPosition.y,

                                worldZ:
                                    worldPosition.z,

                                screenX:
                                    screenPosition.x.toFixed(3),

                                screenY:
                                    screenPosition.y.toFixed(3),

                                cameraDistance:
                                    cameraDistance.toFixed(3),

                                cameraChanged,

                                viewportChanged,

                                insideViewport,

                            });


                            console.groupEnd();

                        }


                        // STORE CURRENT SAMPLE

                        movementDebugRef.current = {

                            icao24:
                                flight.icao24,

                            timestamp:
                                currentTimeSeconds,

                            worldPosition,

                            screenPosition,

                            cameraMatrix:
                                debugCameraMatrix.clone(),

                            viewportWidth:
                                size.width,

                            viewportHeight:
                                size.height,

                        };

                    }

                }

            }


            // ==========================================
            // END TEMPORARY MOVEMENT VERIFICATION
            // ==========================================


            instanceIndex++;

        }


        // UPDATE ACTIVE INSTANCE COUNT

        mesh.count = instanceIndex;


        // MARK GPU BUFFER FOR UPDATE

        mesh.instanceMatrix.needsUpdate =
            true;

    });


    // GPU INSTANCED AIRCRAFT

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