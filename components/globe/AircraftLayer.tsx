"use client";

import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
} from "react";

import { useFrame } from "@react-three/fiber";

import {
    BufferGeometry,
    InstancedMesh,
    Object3D,
    DynamicDrawUsage,
    MathUtils,
    PerspectiveCamera,
    Vector3,
} from "three";

import type { Flight } from "@/lib/flight";

import type {
    PredictedPosition,
} from "@/lib/dead-reckoning";

import {
    writeCartesianPosition,
} from "@/lib/geo";

import {
    createAircraftOrientationContext,
    updateAircraftQuaternion,
} from "@/lib/orientation";

import {
    writeReconciledPosition,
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
    createLowPolyAircraftGeometry,
} from "@/lib/aircraft-lod-geometry";

import {
    calculateProjectedAircraftSize,
    selectAircraftLOD,
    type AircraftLOD,
} from "@/lib/aircraft-lod";

import {
    updateInstanceBuffer,
} from "@/lib/instance-buffer";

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

const ENABLE_AIRCRAFT_LOD = true;

const ENABLE_PARTIAL_MATRIX_UPLOAD = true;


// INTERFACES

interface AircraftLayerProps {
    flights: Flight[];
}


// GEOMETRY UTILITIES

function getGeometryBoundingRadius(
    geometry: BufferGeometry
): number {

    geometry.computeBoundingSphere();

    const sphere = geometry.boundingSphere;

    if (!sphere) {
        return 1;
    }

    return sphere.radius +
        sphere.center.length();
}


function getGeometryTriangleCount(
    geometry: BufferGeometry
): number {

    if (geometry.index) {

        return geometry.index.count / 3;

    }

    return geometry.getAttribute(
        "position"
    ).count / 3;
}


// AIRCRAFT LAYER

export default function AircraftLayer({
    flights,
}: AircraftLayerProps) {


    // INSTANCED MESH REFERENCES

    const detailedMeshRef =
        useRef<InstancedMesh>(null);

    const lowPolyMeshRef =
        useRef<InstancedMesh>(null);


    // AIRCRAFT GEOMETRIES

    const detailedGeometry =
        useAircraftGeometry();

    const lowPolyGeometry = useMemo(
        () => createLowPolyAircraftGeometry(),
        []
    );


    // RECONCILED AIRCRAFT DATA

    const aircraftMapRef =
        useFlightReconciliation(flights);


    // PERSISTENT LOD STATE

    const lodState = useMemo(
        () => new Map<string, AircraftLOD>(),
        []
    );


    // REUSABLE TRANSFORMATION OBJECT

    const dummy = useMemo(
        () => new Object3D(),
        []
    );


    // REUSABLE GEOGRAPHIC POSITION

    const predictedPosition =
        useMemo<PredictedPosition>(
            () => ({
                latitude: 0,
                longitude: 0,
                altitude: 0,
            }),
            []
        );


    // REUSABLE CAMERA SPACE POSITION

    const cameraSpacePosition = useMemo(
        () => new Vector3(),
        []
    );


    // REUSABLE FRUSTUM CONTEXT

    const frustumContext = useMemo(
        () => createFrustumVisibilityContext(),
        []
    );


    // REUSABLE ORIENTATION CONTEXT

    const orientationContext = useMemo(
        () => createAircraftOrientationContext(),
        []
    );


    // GEOMETRY BOUNDING RADII

    const detailedBoundingRadius = useMemo(
        () => getGeometryBoundingRadius(
            detailedGeometry
        ),
        [detailedGeometry]
    );

    const lowPolyBoundingRadius = useMemo(
        () => getGeometryBoundingRadius(
            lowPolyGeometry
        ),
        [lowPolyGeometry]
    );


    // GEOMETRY TRIANGLE COUNTS

    const detailedTriangleCount = useMemo(
        () => getGeometryTriangleCount(
            detailedGeometry
        ),
        [detailedGeometry]
    );

    const lowPolyTriangleCount = useMemo(
        () => getGeometryTriangleCount(
            lowPolyGeometry
        ),
        [lowPolyGeometry]
    );


    // CONFIGURE INSTANCE BUFFERS

    useLayoutEffect(() => {

        const detailedMesh =
            detailedMeshRef.current;

        const lowPolyMesh =
            lowPolyMeshRef.current;

        if (detailedMesh) {

            detailedMesh.instanceMatrix.setUsage(
                DynamicDrawUsage
            );

        }

        if (lowPolyMesh) {

            lowPolyMesh.instanceMatrix.setUsage(
                DynamicDrawUsage
            );

        }

    }, [detailedGeometry, lowPolyGeometry]);


    // CLEAN UP REMOVED AIRCRAFT LOD STATE

    useLayoutEffect(() => {

        const aircraftMap =
            aircraftMapRef.current;

        for (const icao24 of lodState.keys()) {

            if (!aircraftMap.has(icao24)) {

                lodState.delete(icao24);

            }
        }

    }, [flights, aircraftMapRef, lodState]);


    // DISPOSE PROCEDURAL GEOMETRY

    useEffect(() => {

        return () => {

            lowPolyGeometry.dispose();

        };

    }, [lowPolyGeometry]);


    // RENDER LOOP

    useFrame(({ camera, size }) => {

        const detailedMesh =
            detailedMeshRef.current;

        const lowPolyMesh =
            lowPolyMeshRef.current;


        if (
            !detailedMesh ||
            !lowPolyMesh ||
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


        // UPDATE CAMERA FRUSTUM

        if (ENABLE_FRUSTUM_CULLING) {

            updateCameraFrustum(
                frustumContext,
                camera
            );

        } else {

            camera.updateMatrixWorld(true);

        }


        // EARTH OCCLUSION CONTEXT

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


        // FRAME SCALING CONSTANT

        const pixelScaleFactor =
            targetPixelSize /
            size.height *
            projectionFactor;


        // FRAME COUNTERS

        let detailedInstanceIndex = 0;

        let lowPolyInstanceIndex = 0;

        let occlusionCulledCount = 0;

        let frustumCulledCount = 0;

        let capacityCulledCount = 0;

        let lodTransitionCount = 0;


        // PROCESS AIRCRAFT

        for (const aircraft of aircraftMap.values()) {

            const flight = aircraft.flight;


            // ALLOCATION-FREE PREDICTION
            // AND RECONCILIATION

            writeReconciledPosition(
                aircraft,
                currentTimeSeconds,
                predictedPosition
            );


            // DISPLAY ALTITUDE

            const altitude = Math.max(
                predictedPosition.altitude,
                CONFIG.minDisplayAltitudeMeters
            );


            // GEOGRAPHIC TO CARTESIAN

            writeCartesianPosition(
                predictedPosition.latitude,
                predictedPosition.longitude,
                altitude,
                dummy.position
            );


            // CAMERA SPACE POSITION

            cameraSpacePosition
                .copy(dummy.position)
                .applyMatrix4(
                    camera.matrixWorldInverse
                );


            const actualDepth =
                -cameraSpacePosition.z;

            const depth = Math.max(
                actualDepth,
                camera.near
            );


            // MODEL SCALE

            const worldScale =
                pixelScaleFactor * depth;

            const scale = MathUtils.clamp(
                worldScale,
                CONFIG.minScale,
                CONFIG.maxScale
            );


            // PREVIOUS AIRCRAFT LOD

            const previousLOD =
                lodState.get(flight.icao24);


            // SELECT CURRENT LOD

            let currentLOD: AircraftLOD =
                "detailed";

            if (ENABLE_AIRCRAFT_LOD) {

                const projectedSize =
                    calculateProjectedAircraftSize(
                        scale,
                        actualDepth,
                        size.height,
                        projectionFactor
                    );

                currentLOD = selectAircraftLOD(
                    projectedSize,
                    previousLOD
                );
            }


            // GEOMETRY-SPECIFIC BOUNDING RADIUS

            const modelBoundingRadius =
                currentLOD === "low"

                    ? lowPolyBoundingRadius

                    : detailedBoundingRadius;

            const boundingRadius =
                modelBoundingRadius * scale;


            // STAGE 1 — EARTH OCCLUSION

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


            // SHARED INSTANCE CAPACITY

            const renderedCount =
                detailedInstanceIndex +
                lowPolyInstanceIndex;

            if (
                renderedCount >=
                CONFIG.maxInstances
            ) {

                capacityCulledCount++;

                continue;
            }


            // UPDATE LOD STATE

            if (currentLOD !== previousLOD) {

                lodState.set(
                    flight.icao24,
                    currentLOD
                );

                if (previousLOD !== undefined) {

                    lodTransitionCount++;

                }
            }


            // ALLOCATION-FREE ORIENTATION

            updateAircraftQuaternion(
                orientationContext,
                predictedPosition.latitude,
                predictedPosition.longitude,
                flight.trueTrackDegrees ?? 0,
                dummy.quaternion
            );


            // APPLY TRANSFORMATION

            dummy.scale.setScalar(scale);

            dummy.updateMatrix();


            // ROUTE TO APPROPRIATE MESH

            if (currentLOD === "low") {

                lowPolyMesh.setMatrixAt(
                    lowPolyInstanceIndex,
                    dummy.matrix
                );

                lowPolyInstanceIndex++;

            } else {

                detailedMesh.setMatrixAt(
                    detailedInstanceIndex,
                    dummy.matrix
                );

                detailedInstanceIndex++;

            }
        }


        // UPDATE DETAILED INSTANCE BUFFER

        const detailedMatrixUploadBytes =
            updateInstanceBuffer(
                detailedMesh,
                detailedInstanceIndex,
                ENABLE_PARTIAL_MATRIX_UPLOAD
            );


        // UPDATE LOW-POLY INSTANCE BUFFER

        const lowPolyMatrixUploadBytes =
            updateInstanceBuffer(
                lowPolyMesh,
                lowPolyInstanceIndex,
                ENABLE_PARTIAL_MATRIX_UPLOAD
            );


        // TOTAL RENDERED AIRCRAFT

        const renderedAircraftCount =
            detailedInstanceIndex +
            lowPolyInstanceIndex;


        // AIRCRAFT TRIANGLE WORKLOAD

        const aircraftTriangleCount =

            detailedInstanceIndex *
            detailedTriangleCount +

            lowPolyInstanceIndex *
            lowPolyTriangleCount;


        const aircraftTrianglesWithoutLOD =
            renderedAircraftCount *
            detailedTriangleCount;


        // INSTANCE BUFFER STATISTICS

        const matrixUploadBytes =

            detailedMatrixUploadBytes +

            lowPolyMatrixUploadBytes;


        // FULL-BUFFER BASELINE
        //
        // Only non-empty meshes would have
        // required subsequent full uploads.

        const matrixFullUploadBytes =

            (
                detailedInstanceIndex > 0

                    ? detailedMesh.instanceMatrix
                        .array.byteLength

                    : 0
            ) +

            (
                lowPolyInstanceIndex > 0

                    ? lowPolyMesh.instanceMatrix
                        .array.byteLength

                    : 0
            );


        // TOTAL ALLOCATED MATRIX STORAGE

        const matrixAllocatedBytes =

            detailedMesh.instanceMatrix
                .array.byteLength +

            lowPolyMesh.instanceMatrix
                .array.byteLength;


        // UPDATE VISIBILITY STATISTICS

        aircraftRenderStats.fetchedAircraftCount =
            aircraftMap.size;

        aircraftRenderStats.occlusionCulledCount =
            occlusionCulledCount;

        aircraftRenderStats.frustumCulledCount =
            frustumCulledCount;

        aircraftRenderStats.capacityCulledCount =
            capacityCulledCount;

        aircraftRenderStats.renderedAircraftCount =
            renderedAircraftCount;


        // UPDATE LOD STATISTICS

        aircraftRenderStats.detailedAircraftCount =
            detailedInstanceIndex;

        aircraftRenderStats.lowPolyAircraftCount =
            lowPolyInstanceIndex;

        aircraftRenderStats.lodTransitionCount =
            lodTransitionCount;

        aircraftRenderStats.aircraftTriangleCount =
            aircraftTriangleCount;

        aircraftRenderStats.aircraftTrianglesWithoutLOD =
            aircraftTrianglesWithoutLOD;

        aircraftRenderStats.lodTrianglesSaved =
            aircraftTrianglesWithoutLOD -
            aircraftTriangleCount;


        // UPDATE MATRIX BUFFER STATISTICS

        aircraftRenderStats.lowPolyMatrixUploadBytes =
            lowPolyMatrixUploadBytes;

        aircraftRenderStats.detailedMatrixUploadBytes =
            detailedMatrixUploadBytes;

        aircraftRenderStats.matrixUploadBytes =
            matrixUploadBytes;

        aircraftRenderStats.matrixFullUploadBytes =
            matrixFullUploadBytes;

        aircraftRenderStats.matrixUploadBytesSaved =
            matrixFullUploadBytes -
            matrixUploadBytes;

        aircraftRenderStats.matrixAllocatedBytes =
            matrixAllocatedBytes;

        aircraftRenderStats.partialMatrixUploadEnabled =
            ENABLE_PARTIAL_MATRIX_UPLOAD;

    });


    // RENDER BOTH INSTANCED MESHES

    return (

        <>

            {/* DETAILED AIRCRAFT */}

            <instancedMesh
                ref={detailedMeshRef}
                args={[
                    detailedGeometry,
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


            {/* LOW-POLY AIRCRAFT */}

            <instancedMesh
                ref={lowPolyMeshRef}
                args={[
                    lowPolyGeometry,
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

        </>

    );

}