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
    CPU_PROFILING_ENABLED,
    aircraftCPUProfiler,
    aircraftCPUProfileSampler,
    beginAircraftCPUFrame,
    recordAircraftCPUFrame,
    resetAircraftCPUProfiling,
} from "@/lib/cpu-profile-runtime";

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

    const sphere =
        geometry.boundingSphere;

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


    // REUSABLE PREDICTED POSITION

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


    // CONFIGURE INSTANCE BUFFER USAGE

    useLayoutEffect(() => {

        detailedMeshRef.current
            ?.instanceMatrix.setUsage(
                DynamicDrawUsage
            );

        lowPolyMeshRef.current
            ?.instanceMatrix.setUsage(
                DynamicDrawUsage
            );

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


        // GET ACTIVE MESHES

        const detailedMesh =
            detailedMeshRef.current;

        const lowPolyMesh =
            lowPolyMeshRef.current;


        // VALIDATE RENDERING CONTEXT

        if (
            !detailedMesh ||
            !lowPolyMesh ||
            !(camera instanceof PerspectiveCamera) ||
            size.height <= 0 ||
            size.width <= 0
        ) {

            return;

        }


        // CPU PROFILING CONTEXT

        const profiler =
            aircraftCPUProfiler;


        // BEGIN CPU FRAME PROFILING
        //
        // Detailed frames also initialize the
        // rotating aircraft sampling sequence.

        const detailedSample =

            CPU_PROFILING_ENABLED

                ? beginAircraftCPUFrame()

                : false;


        try {


            // =========================================
            // STAGE 1 — CAMERA PREPARATION
            // =========================================

            // FRAME-LEVEL STAGE:
            // MEASURE COMPLETELY ON DETAILED FRAMES

            if (detailedSample) {

                profiler.beginStage(
                    "cameraPreparation"
                );

            }


            // CURRENT FRAME TIMESTAMP

            const currentTimeSeconds =
                Date.now() / 1000;


            // RECONCILED AIRCRAFT MAP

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


            if (detailedSample) {

                profiler.endStage();

            }


            // =========================================
            // FRAME COUNTERS
            // =========================================

            let detailedInstanceIndex = 0;

            let lowPolyInstanceIndex = 0;

            let occlusionCulledCount = 0;

            let frustumCulledCount = 0;

            let capacityCulledCount = 0;

            let lodTransitionCount = 0;


            // AIRCRAFT PROFILING INDEX
            //
            // Used only during detailed sampled frames.

            let aircraftProfileIndex = 0;


            // =========================================
            // PROCESS AIRCRAFT
            // =========================================

            for (const aircraft of aircraftMap.values()) {

                const flight =
                    aircraft.flight;


                // ROTATING AIRCRAFT SAMPLING
                //
                // Only selected aircraft receive
                // individual stage timing.
                //
                // All aircraft still receive normal
                // rendering calculations.

                const profileAircraft =

                    detailedSample &&

                    aircraftCPUProfileSampler
                        .shouldSampleAircraft(

                            aircraftProfileIndex++

                        );


                // =====================================
                // STAGE 2 — POSITION PREDICTION
                // =====================================

                if (profileAircraft) {

                    profiler.beginStage(
                        "prediction"
                    );

                }


                // ALLOCATION-FREE DEAD RECKONING
                // AND POSITION RECONCILIATION

                writeReconciledPosition(

                    aircraft,

                    currentTimeSeconds,

                    predictedPosition

                );


                if (profileAircraft) {

                    profiler.endStage();

                }


                // =====================================
                // STAGE 3 — GEOGRAPHIC CONVERSION
                // =====================================

                if (profileAircraft) {

                    profiler.beginStage(
                        "geographicConversion"
                    );

                }


                // DISPLAY ALTITUDE

                const altitude = Math.max(

                    predictedPosition.altitude,

                    CONFIG.minDisplayAltitudeMeters

                );


                // GEOGRAPHIC TO CARTESIAN POSITION

                writeCartesianPosition(

                    predictedPosition.latitude,

                    predictedPosition.longitude,

                    altitude,

                    dummy.position

                );


                if (profileAircraft) {

                    profiler.endStage();

                }


                // =====================================
                // STAGE 4 — PROJECTION AND SCALING
                // =====================================

                if (profileAircraft) {

                    profiler.beginStage(
                        "projectionAndScaling"
                    );

                }


                // TRANSFORM POSITION INTO CAMERA SPACE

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


                // CAMERA-DEPENDENT WORLD SCALE

                const worldScale =
                    pixelScaleFactor * depth;


                const scale = MathUtils.clamp(

                    worldScale,

                    CONFIG.minScale,

                    CONFIG.maxScale

                );


                if (profileAircraft) {

                    profiler.endStage();

                }


                // =====================================
                // STAGE 5 — LOD SELECTION
                // =====================================

                if (profileAircraft) {

                    profiler.beginStage(
                        "lodSelection"
                    );

                }


                // PREVIOUS AIRCRAFT LOD

                const previousLOD =
                    lodState.get(
                        flight.icao24
                    );


                // DEFAULT GEOMETRY

                let currentLOD: AircraftLOD =
                    "detailed";


                // SCREEN-SPACE LOD SELECTION

                if (ENABLE_AIRCRAFT_LOD) {

                    const projectedSize =
                        calculateProjectedAircraftSize(

                            scale,

                            actualDepth,

                            size.height,

                            projectionFactor

                        );


                    currentLOD =
                        selectAircraftLOD(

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


                if (profileAircraft) {

                    profiler.endStage();

                }


                // =====================================
                // STAGE 6 — EARTH OCCLUSION
                // =====================================

                let occluded = false;


                if (occlusionContext) {


                    if (profileAircraft) {

                        profiler.beginStage(
                            "earthOcclusion"
                        );

                    }


                    occluded =
                        isAircraftOccluded(

                            occlusionContext,

                            dummy.position,

                            boundingRadius

                        );


                    if (profileAircraft) {

                        profiler.endStage();

                    }

                }


                // REJECT OCCLUDED AIRCRAFT
                //
                // Always complete the active profiling
                // stage before continuing the loop.

                if (occluded) {

                    occlusionCulledCount++;

                    continue;

                }


                // =====================================
                // STAGE 7 — FRUSTUM CULLING
                // =====================================

                let insideFrustum = true;


                if (ENABLE_FRUSTUM_CULLING) {


                    if (profileAircraft) {

                        profiler.beginStage(
                            "frustumCulling"
                        );

                    }


                    insideFrustum =
                        isAircraftInsideFrustum(

                            frustumContext,

                            dummy.position,

                            boundingRadius

                        );


                    if (profileAircraft) {

                        profiler.endStage();

                    }

                }


                // REJECT AIRCRAFT OUTSIDE VIEWPORT

                if (!insideFrustum) {

                    frustumCulledCount++;

                    continue;

                }


                // =====================================
                // SHARED INSTANCE CAPACITY
                // =====================================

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


                // =====================================
                // UPDATE PERSISTENT LOD STATE
                // =====================================

                if (currentLOD !== previousLOD) {

                    lodState.set(

                        flight.icao24,

                        currentLOD

                    );


                    if (previousLOD !== undefined) {

                        lodTransitionCount++;

                    }

                }


                // =====================================
                // STAGE 8 — AIRCRAFT ORIENTATION
                // =====================================

                if (profileAircraft) {

                    profiler.beginStage(
                        "orientation"
                    );

                }


                // ALLOCATION-FREE ORIENTATION

                updateAircraftQuaternion(

                    orientationContext,

                    predictedPosition.latitude,

                    predictedPosition.longitude,

                    flight.trueTrackDegrees ?? 0,

                    dummy.quaternion

                );


                if (profileAircraft) {

                    profiler.endStage();

                }


                // =====================================
                // STAGE 9 — MATRIX WRITING
                // =====================================

                if (profileAircraft) {

                    profiler.beginStage(
                        "matrixWriting"
                    );

                }


                // APPLY MODEL SCALE

                dummy.scale.setScalar(scale);


                // COMPOSE TRANSFORMATION MATRIX

                dummy.updateMatrix();


                // ROUTE AIRCRAFT TO APPROPRIATE MESH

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


                if (profileAircraft) {

                    profiler.endStage();

                }

            }


            // =========================================
            // STAGE 10 — BUFFER SCHEDULING
            // =========================================

            // FRAME-LEVEL STAGE:
            // MEASURE COMPLETELY ON DETAILED FRAMES

            if (detailedSample) {

                profiler.beginStage(
                    "bufferScheduling"
                );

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


            if (detailedSample) {

                profiler.endStage();

            }


            // =========================================
            // RENDERED AIRCRAFT STATISTICS
            // =========================================

            const renderedAircraftCount =

                detailedInstanceIndex +

                lowPolyInstanceIndex;


            // =========================================
            // TRIANGLE STATISTICS
            // =========================================

            const aircraftTriangleCount =

                detailedInstanceIndex *
                detailedTriangleCount +

                lowPolyInstanceIndex *
                lowPolyTriangleCount;


            const aircraftTrianglesWithoutLOD =

                renderedAircraftCount *

                detailedTriangleCount;


            // =========================================
            // MATRIX BUFFER STATISTICS
            // =========================================

            const matrixUploadBytes =

                detailedMatrixUploadBytes +

                lowPolyMatrixUploadBytes;


            // FULL-BUFFER BASELINE
            //
            // Only active meshes would require
            // subsequent full-buffer uploads.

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


            // =========================================
            // PUBLISH VISIBILITY STATISTICS
            // =========================================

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


            // =========================================
            // PUBLISH LOD STATISTICS
            // =========================================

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


            // =========================================
            // PUBLISH MATRIX BUFFER STATISTICS
            // =========================================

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


            // =========================================
            // COMPLETE CPU PROFILING
            // =========================================

            if (CPU_PROFILING_ENABLED) {

                recordAircraftCPUFrame();

            }


        } catch (error) {


            // RESET PROFILER AND AIRCRAFT SAMPLER
            //
            // Prevent incomplete profiling frames
            // from corrupting subsequent measurements.

            if (CPU_PROFILING_ENABLED) {

                resetAircraftCPUProfiling();

            }


            // PRESERVE ORIGINAL ERROR

            throw error;

        }

    });


    // =============================================
    // RENDER INSTANCED AIRCRAFT MESHES
    // =============================================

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