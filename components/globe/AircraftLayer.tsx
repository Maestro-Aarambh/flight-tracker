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

import {
    getAircraftQuaternion,
} from "@/lib/orientation";

import {
    getReconciledPosition,
} from "@/lib/flight-reconciliation";

import {
    useAircraftGeometry,
} from "@/hooks/useAircraftGeometry";

import {
    useFlightReconciliation,
} from "@/hooks/useFlightReconciliation";

import {
    createEarthOcclusionContext,
    isAircraftOccluded,
} from "@/lib/aircraft-visibility";

import {
    createFrustumVisibilityContext,
    updateCameraFrustum,
    isAircraftInsideFrustum,
} from "@/lib/frustum-visibility";

import {
    aircraftRenderStats,
} from "@/lib/render-stats";

import {
    RENDER_CONFIG,
} from "@/lib/render-config";


// CONFIGURATION

const CONFIG = RENDER_CONFIG.aircraft;

const CAMERA_CONFIG = RENDER_CONFIG.camera;


// FEATURE TOGGLES

const ENABLE_OCCLUSION_CULLING = true;

const ENABLE_FRUSTUM_CULLING = true;


// INTERFACES

interface AircraftLayerProps {
    flights: Flight[];
}


// AIRCRAFT LAYER

export default function AircraftLayer({

    flights,

}: AircraftLayerProps) {


    // INSTANCED MESH

    const meshRef =
        useRef<InstancedMesh>(null);


    // LOAD AIRCRAFT GEOMETRY

    const geometry =
        useAircraftGeometry();


    // RECONCILED AIRCRAFT DATA

    const aircraftMapRef =
        useFlightReconciliation(flights);


    // REUSABLE RENDERING OBJECTS

    const dummy = useMemo(

        () => new Object3D(),

        []

    );

    const cameraSpacePosition = useMemo(

        () => new Vector3(),

        []

    );


    // REUSABLE FRUSTUM CONTEXT

    const frustumContext = useMemo(

        () => createFrustumVisibilityContext(),

        []

    );


    // CONSERVATIVE MODEL BOUNDING RADIUS

    const modelBoundingRadius = useMemo(() => {

        geometry.computeBoundingSphere();

        const sphere = geometry.boundingSphere;

        if (!sphere) return 1;

        return sphere.radius +
            sphere.center.length();

    }, [geometry]);


    // CONFIGURE INSTANCE BUFFER

    useLayoutEffect(() => {

        const mesh = meshRef.current;

        if (!mesh) return;

        mesh.instanceMatrix.setUsage(
            DynamicDrawUsage
        );

    }, [geometry]);


    // RENDER LOOP

    useFrame(({ camera, size }) => {


        const mesh = meshRef.current;


        if (

            !mesh ||

            !(camera instanceof PerspectiveCamera) ||

            size.height <= 0 ||

            size.width <= 0

        ) {

            return;

        }


        // CURRENT FRAME TIMESTAMP

        const currentTimeSeconds =
            Date.now() / 1000;


        const aircraftMap =
            aircraftMapRef.current;


        // UPDATE CAMERA MATRICES AND FRUSTUM

        if (ENABLE_FRUSTUM_CULLING) {

            updateCameraFrustum(

                frustumContext,

                camera

            );

        } else {

            camera.updateMatrixWorld(true);

        }


        // PREPARE EARTH OCCLUSION CONTEXT

        const occlusionContext =
            ENABLE_OCCLUSION_CULLING

                ? createEarthOcclusionContext(
                    camera.position
                )

                : null;


        // CAMERA PROJECTION

        const fovRadians =
            MathUtils.degToRad(
                camera.getEffectiveFOV()
            );

        const projectionFactor =

            2 * Math.tan(fovRadians / 2);


        const cameraDistance =
            camera.position.length();


        // CAMERA-DEPENDENT AIRCRAFT SIZE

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


        const targetPixelSize =
            MathUtils.lerp(

                CONFIG.minPixelSize,

                CONFIG.maxPixelSize,

                Math.pow(zoomRatio, 3)

            );


        // FRAME COUNTERS

        let instanceIndex = 0;

        let occlusionCulledCount = 0;

        let frustumCulledCount = 0;

        let capacityCulledCount = 0;


        // PROCESS AIRCRAFT

        for (const aircraft of aircraftMap.values()) {


            const flight = aircraft.flight;


            // PREDICT CURRENT POSITION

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


            // GEOGRAPHIC TO CARTESIAN

            const position = latLonToCartesian(

                predicted.latitude,

                predicted.longitude,

                altitude

            );


            dummy.position.set(...position);


            // CAMERA SPACE POSITION

            cameraSpacePosition

                .copy(dummy.position)

                .applyMatrix4(
                    camera.matrixWorldInverse
                );


            // CALCULATE MODEL SCALE

            const depth = Math.max(

                -cameraSpacePosition.z,

                camera.near

            );


            const visibleHeight =
                depth * projectionFactor;


            const worldScale =

                targetPixelSize /

                size.height *

                visibleHeight;


            const scale = MathUtils.clamp(

                worldScale,

                CONFIG.minScale,

                CONFIG.maxScale

            );


            // ACTUAL SCALED BOUNDING RADIUS

            const boundingRadius =

                modelBoundingRadius * scale;


            // STAGE 1 — EARTH OCCLUSION CULLING

            if (

                occlusionContext &&

                isAircraftOccluded(

                    occlusionContext,

                    dummy.position,

                    boundingRadius

                )

            ) {

                occlusionCulledCount++;

                continue;

            }


            // STAGE 2 — FRUSTUM CULLING

            if (

                ENABLE_FRUSTUM_CULLING &&

                !isAircraftInsideFrustum(

                    frustumContext,

                    dummy.position,

                    boundingRadius

                )

            ) {

                frustumCulledCount++;

                continue;

            }


            // INSTANCE CAPACITY CHECK

            if (
                instanceIndex >= CONFIG.maxInstances
            ) {

                capacityCulledCount++;

                continue;

            }


            // CALCULATE AIRCRAFT ORIENTATION

            dummy.quaternion.copy(

                getAircraftQuaternion(

                    predicted.latitude,

                    predicted.longitude,

                    flight.trueTrackDegrees ?? 0

                )

            );


            // APPLY MODEL SCALE

            dummy.scale.setScalar(scale);


            // UPDATE INSTANCE TRANSFORMATION

            dummy.updateMatrix();


            mesh.setMatrixAt(

                instanceIndex,

                dummy.matrix

            );


            instanceIndex++;

        }


        // SUBMIT ONLY SURVIVING INSTANCES

        mesh.count = instanceIndex;

        mesh.instanceMatrix.needsUpdate = true;


        // UPDATE PERFORMANCE STATISTICS

        aircraftRenderStats.fetchedAircraftCount =
            aircraftMap.size;

        aircraftRenderStats.occlusionCulledCount =
            occlusionCulledCount;

        aircraftRenderStats.frustumCulledCount =
            frustumCulledCount;

        aircraftRenderStats.renderedAircraftCount =
            instanceIndex;

        aircraftRenderStats.capacityCulledCount =
            capacityCulledCount;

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