"use client";

import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
} from "react";

import { useFrame } from "@react-three/fiber";

import type { ThreeEvent } from "@react-three/fiber";
import type { RefObject } from "react";

import {
    BufferGeometry,
    InstancedMesh,
    Object3D,
    DynamicDrawUsage,
    MathUtils,
    PerspectiveCamera,
    Vector3,
    Color,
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
    createCartesianOrientationContext,
    writeCartesianAircraftQuaternion,
} from "@/lib/cartesian-orientation";

import {
    writeReconciledPosition,
} from "@/lib/flight-reconciliation";

import {
    AircraftPredictionCache,
} from "@/lib/aircraft-prediction-cache";

import {
    createAircraftPredictionContext,
    writeAdaptiveAircraftPosition,
} from "@/lib/aircraft-prediction";

import {
    selectSimulationPolicy,
} from "@/lib/prediction-scheduler";

import {
    predictionRenderStats,
    resetPredictionRefreshCounters,
    recordPredictionRefreshReason,
} from "@/lib/prediction-render-stats";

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


// =============================================
// CONFIGURATION
// =============================================

const CONFIG = RENDER_CONFIG.aircraft;

const CAMERA_CONFIG = RENDER_CONFIG.camera;


// FEATURE TOGGLES

const ENABLE_OCCLUSION_CULLING = true;

const ENABLE_FRUSTUM_CULLING = true;

const ENABLE_AIRCRAFT_LOD = true;

const ENABLE_PARTIAL_MATRIX_UPLOAD = true;

const ENABLE_ADAPTIVE_PREDICTION = true;


// FRAME EXECUTION PRIORITY

const AIRCRAFT_FRAME_PRIORITY = -0.1;


// =============================================
// INTERFACES
// =============================================

export interface AircraftTrackingPosition {
    icao24: string | null;
    position: Vector3;
}

interface AircraftLayerProps {
    trackingPositionRef: RefObject<AircraftTrackingPosition>;

    flights: Flight[];

    selectedAircraftId: string | null;

    onAircraftSelect: (flight: Flight) => void;

}


// =============================================
// GEOMETRY UTILITIES
// =============================================

function getGeometryBoundingRadius(
    geometry: BufferGeometry
): number {

    geometry.computeBoundingSphere();

    const sphere = geometry.boundingSphere;

    if (!sphere) {

        return 1;

    }

    return (
        sphere.radius +
        sphere.center.length()
    );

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


// =============================================
// AIRCRAFT LAYER
// =============================================

export default function AircraftLayer({

    flights,

    selectedAircraftId,

    onAircraftSelect,
    trackingPositionRef,

}: AircraftLayerProps) {


    // =========================================
    // INSTANCED MESH REFERENCES
    // =========================================

    const detailedMeshRef =
        useRef<InstancedMesh>(null);

    const lowPolyMeshRef =
        useRef<InstancedMesh>(null);


    // =========================================
    // AIRCRAFT INSTANCE MAPPINGS
    // =========================================

    const detailedAircraftMapping =
        useRef<Flight[]>([]);

    const lowPolyAircraftMapping =
        useRef<Flight[]>([]);


    // =========================================
    // AIRCRAFT COLOURS
    // =========================================

    const normalColor = useMemo(

        () => new Color(CONFIG.color),

        []

    );

    const selectedColor = useMemo(

        () => new Color(CONFIG.selectedColor),

        []

    );


    // =========================================
    // AIRCRAFT CLICK HANDLER
    // =========================================

    function handleAircraftClick(

        event: ThreeEvent<MouseEvent>,

        mapping: Flight[]

    ) {

        // Ignore camera dragging.

        if (event.delta > 5) {

            return;

        }


        const instanceId = event.instanceId;


        if (instanceId === undefined) {

            return;

        }


        const flight = mapping[instanceId];


        if (!flight) {

            return;

        }


        // Prevent selection of aircraft
        // positioned behind the clicked aircraft.

        event.stopPropagation();


        onAircraftSelect(flight);

    }


    // =========================================
    // GEOMETRIES
    // =========================================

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


    // ADAPTIVE PREDICTION CACHE

    const predictionCache = useMemo(

        () => new AircraftPredictionCache(),

        []

    );


    const predictionContext = useMemo(

        () => createAircraftPredictionContext(),

        []

    );


    // REUSABLE RENDER OBJECTS

    const dummy = useMemo(

        () => new Object3D(),

        []

    );


    // ORIGINAL PREDICTION FALLBACK

    const predictedPosition =
        useMemo<PredictedPosition>(

            () => ({

                latitude: 0,

                longitude: 0,

                altitude: 0,

            }),

            []

        );


    const cameraSpacePosition = useMemo(

        () => new Vector3(),

        []

    );


    // FRUSTUM CONTEXT

    const frustumContext = useMemo(

        () => createFrustumVisibilityContext(),

        []

    );


    // GEOGRAPHIC ORIENTATION CONTEXT

    const orientationContext = useMemo(

        () => createAircraftOrientationContext(),

        []

    );


    // CARTESIAN ORIENTATION CONTEXT

    const cartesianOrientationContext = useMemo(

        () => createCartesianOrientationContext(),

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


    // =========================================
    // CONFIGURE INSTANCE BUFFER USAGE
    // =========================================

    useLayoutEffect(() => {

        const detailedMesh =
            detailedMeshRef.current;

        const lowPolyMesh =
            lowPolyMeshRef.current;


        if (detailedMesh) {

            detailedMesh.instanceMatrix.setUsage(
                DynamicDrawUsage
            );

            // Initialize the instance colour buffer.

            detailedMesh.setColorAt(
                0,
                normalColor
            );

            detailedMesh.instanceColor?.setUsage(
                DynamicDrawUsage
            );

            if (detailedMesh.instanceColor) {

                detailedMesh.instanceColor.needsUpdate =
                    true;

            }

        }


        if (lowPolyMesh) {

            lowPolyMesh.instanceMatrix.setUsage(
                DynamicDrawUsage
            );

            lowPolyMesh.setColorAt(
                0,
                normalColor
            );

            lowPolyMesh.instanceColor?.setUsage(
                DynamicDrawUsage
            );

            if (lowPolyMesh.instanceColor) {

                lowPolyMesh.instanceColor.needsUpdate =
                    true;

            }

        }

    }, [

        detailedGeometry,

        lowPolyGeometry,

        normalColor,

    ]);


    // =========================================
    // CLEAN UP INACTIVE AIRCRAFT STATE
    // =========================================

    useLayoutEffect(() => {

        const aircraftMap =
            aircraftMapRef.current;


        // REMOVE INACTIVE LOD ENTRIES

        for (const icao24 of lodState.keys()) {

            if (!aircraftMap.has(icao24)) {

                lodState.delete(icao24);

            }

        }


        // REMOVE INACTIVE PREDICTION ENTRIES

        predictionCache.prune(
            aircraftMap
        );

    }, [

        flights,

        aircraftMapRef,

        lodState,

        predictionCache,

    ]);


    // DISPOSE PROCEDURAL GEOMETRY

    useEffect(() => {

        return () => {

            lowPolyGeometry.dispose();

        };

    }, [lowPolyGeometry]);


    // CLEAR PREDICTION CACHE ON UNMOUNT

    useEffect(() => {

        return () => {

            predictionCache.clear();

        };

    }, [predictionCache]);


    // =========================================
    // MAIN AIRCRAFT RENDER LOOP
    // =========================================

    useFrame(({ camera, size }) => {
        // Invalidate the previous sample until the selected aircraft is processed.
        const tracking = trackingPositionRef.current;
        tracking.icao24 = null;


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


        // CPU PROFILING

        const profiler =
            aircraftCPUProfiler;

        const detailedSample =

            CPU_PROFILING_ENABLED

                ? beginAircraftCPUFrame()

                : false;


        try {


            // =====================================
            // STAGE 1 — CAMERA PREPARATION
            // =====================================

            if (detailedSample) {

                profiler.beginStage(
                    "cameraPreparation"
                );

            }


            const currentTimeSeconds =
                Date.now() / 1000;


            const aircraftMap =
                aircraftMapRef.current;


            // CAMERA FRUSTUM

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


            // SELECT SIMULATION POLICY

            const simulationPolicy =
                selectSimulationPolicy(
                    cameraDistance
                );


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


            const pixelScaleFactor =

                targetPixelSize /

                size.height *

                projectionFactor;


            if (detailedSample) {

                profiler.endStage();

            }


            // =====================================
            // FRAME COUNTERS
            // =====================================

            let detailedInstanceIndex = 0;

            let lowPolyInstanceIndex = 0;

            let occlusionCulledCount = 0;

            let frustumCulledCount = 0;

            let capacityCulledCount = 0;

            let lodTransitionCount = 0;


            // PREDICTION COUNTERS

            let predictionRefreshCount = 0;

            let predictionReuseCount = 0;

            let exactPredictionCount = 0;

            let interpolationCount = 0;


            const refreshReasons =
                predictionRenderStats.refreshReasons;


            resetPredictionRefreshCounters(
                refreshReasons
            );


            // ROTATING PROFILER INDEX

            let aircraftProfileIndex = 0;


            // =====================================
            // PROCESS AIRCRAFT
            // =====================================

            for (const aircraft of aircraftMap.values()) {


                const flight =
                    aircraft.flight;


                // ROTATING AIRCRAFT PROFILING

                const profileAircraft =

                    detailedSample &&

                    aircraftCPUProfileSampler
                        .shouldSampleAircraft(
                            aircraftProfileIndex++
                        );


                // =================================
                // STAGE 2 — POSITION PREDICTION
                // =================================

                if (profileAircraft) {

                    profiler.beginStage(
                        "prediction"
                    );

                }


                if (ENABLE_ADAPTIVE_PREDICTION) {


                    // GET PERSISTENT PREDICTION STATE

                    const predictionState =
                        predictionCache.getOrCreate(
                            flight.icao24
                        );


                    // REFRESH AND INTERPOLATE

                    const refreshReason =
                        writeAdaptiveAircraftPosition(

                            predictionContext,

                            predictionState,

                            aircraft,

                            simulationPolicy,

                            currentTimeSeconds,

                            dummy.position

                        );


                    interpolationCount++;


                    if (refreshReason === "none") {

                        predictionReuseCount++;

                    } else {

                        predictionRefreshCount++;

                        exactPredictionCount += 2;


                        recordPredictionRefreshReason(

                            refreshReasons,

                            refreshReason

                        );

                    }


                } else {


                    // ORIGINAL EXACT PREDICTION

                    writeReconciledPosition(

                        aircraft,

                        currentTimeSeconds,

                        predictedPosition

                    );


                    exactPredictionCount++;

                }


                if (profileAircraft) {

                    profiler.endStage();

                }


                // =================================
                // STAGE 3 — GEOGRAPHIC CONVERSION
                // =================================

                if (!ENABLE_ADAPTIVE_PREDICTION) {


                    if (profileAircraft) {

                        profiler.beginStage(
                            "geographicConversion"
                        );

                    }


                    const altitude = Math.max(

                        predictedPosition.altitude,

                        CONFIG.minDisplayAltitudeMeters

                    );


                    writeCartesianPosition(

                        predictedPosition.latitude,

                        predictedPosition.longitude,

                        altitude,

                        dummy.position

                    );


                    if (profileAircraft) {

                        profiler.endStage();

                    }

                }


                // Publish the actual predicted render position before any culling.
                if (
                    flight.icao24 === selectedAircraftId &&
                    Number.isFinite(dummy.position.x) &&
                    Number.isFinite(dummy.position.y) &&
                    Number.isFinite(dummy.position.z) &&
                    dummy.position.lengthSq() > 0
                ) {
                    tracking.position.copy(dummy.position);
                    tracking.icao24 = flight.icao24;
                }

                // =================================
                // STAGE 4 — PROJECTION AND SCALING
                // =================================

                if (profileAircraft) {

                    profiler.beginStage(
                        "projectionAndScaling"
                    );

                }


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


                // =================================
                // STAGE 5 — LOD SELECTION
                // =================================

                if (profileAircraft) {

                    profiler.beginStage(
                        "lodSelection"
                    );

                }


                const previousLOD =
                    lodState.get(
                        flight.icao24
                    );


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


                    currentLOD =
                        selectAircraftLOD(

                            projectedSize,

                            previousLOD

                        );

                }


                const modelBoundingRadius =

                    currentLOD === "low"

                        ? lowPolyBoundingRadius

                        : detailedBoundingRadius;


                const boundingRadius =
                    modelBoundingRadius * scale;


                if (profileAircraft) {

                    profiler.endStage();

                }


                // =================================
                // STAGE 6 — EARTH OCCLUSION
                // =================================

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


                if (occluded) {

                    occlusionCulledCount++;

                    continue;

                }


                // =================================
                // STAGE 7 — FRUSTUM CULLING
                // =================================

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


                if (!insideFrustum) {

                    frustumCulledCount++;

                    continue;

                }


                // =================================
                // SHARED INSTANCE CAPACITY
                // =================================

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


                // =================================
                // STAGE 8 — AIRCRAFT ORIENTATION
                // =================================

                if (profileAircraft) {

                    profiler.beginStage(
                        "orientation"
                    );

                }


                if (ENABLE_ADAPTIVE_PREDICTION) {


                    // CARTESIAN ORIENTATION

                    writeCartesianAircraftQuaternion(

                        cartesianOrientationContext,

                        dummy.position,

                        flight.trueTrackDegrees ?? 0,

                        dummy.quaternion

                    );


                } else {


                    // ORIGINAL GEOGRAPHIC ORIENTATION

                    updateAircraftQuaternion(

                        orientationContext,

                        predictedPosition.latitude,

                        predictedPosition.longitude,

                        flight.trueTrackDegrees ?? 0,

                        dummy.quaternion

                    );

                }


                if (profileAircraft) {

                    profiler.endStage();

                }


                // =================================
                // STAGE 9 — MATRIX AND COLOUR WRITING
                // =================================

                if (profileAircraft) {

                    profiler.beginStage(
                        "matrixWriting"
                    );

                }


                dummy.scale.setScalar(scale);

                dummy.updateMatrix();


                // DETERMINE AIRCRAFT SELECTION

                const isSelected =

                    flight.icao24 ===
                    selectedAircraftId;


                const aircraftColor =

                    isSelected

                        ? selectedColor

                        : normalColor;


                if (currentLOD === "low") {


                    // WRITE INSTANCE MATRIX

                    lowPolyMesh.setMatrixAt(

                        lowPolyInstanceIndex,

                        dummy.matrix

                    );


                    // WRITE INSTANCE COLOUR

                    lowPolyMesh.setColorAt(

                        lowPolyInstanceIndex,

                        aircraftColor

                    );


                    // MAP INSTANCE TO FLIGHT

                    lowPolyAircraftMapping.current[
                        lowPolyInstanceIndex
                    ] = flight;


                    lowPolyInstanceIndex++;


                } else {


                    // WRITE INSTANCE MATRIX

                    detailedMesh.setMatrixAt(

                        detailedInstanceIndex,

                        dummy.matrix

                    );


                    // WRITE INSTANCE COLOUR

                    detailedMesh.setColorAt(

                        detailedInstanceIndex,

                        aircraftColor

                    );


                    // MAP INSTANCE TO FLIGHT

                    detailedAircraftMapping.current[
                        detailedInstanceIndex
                    ] = flight;


                    detailedInstanceIndex++;

                }


                if (profileAircraft) {

                    profiler.endStage();

                }

            }


            // =====================================
            // STAGE 10 — BUFFER SCHEDULING
            // =====================================

            if (detailedSample) {

                profiler.beginStage(
                    "bufferScheduling"
                );

            }


            const detailedMatrixUploadBytes =
                updateInstanceBuffer(

                    detailedMesh,

                    detailedInstanceIndex,

                    ENABLE_PARTIAL_MATRIX_UPLOAD

                );


            const lowPolyMatrixUploadBytes =
                updateInstanceBuffer(

                    lowPolyMesh,

                    lowPolyInstanceIndex,

                    ENABLE_PARTIAL_MATRIX_UPLOAD

                );


            // =====================================
            // SYNCHRONIZE AIRCRAFT MAPPINGS
            // =====================================

            detailedAircraftMapping.current.length =
                detailedInstanceIndex;


            lowPolyAircraftMapping.current.length =
                lowPolyInstanceIndex;


            // =====================================
            // UPDATE INSTANCE COLOUR BUFFERS
            // =====================================

            if (

                detailedMesh.instanceColor &&

                detailedInstanceIndex > 0

            ) {

                detailedMesh.instanceColor.clearUpdateRanges();

                detailedMesh.instanceColor.addUpdateRange(

                    0,

                    detailedInstanceIndex * 3

                );

                detailedMesh.instanceColor.needsUpdate =
                    true;

            }


            if (

                lowPolyMesh.instanceColor &&

                lowPolyInstanceIndex > 0

            ) {

                lowPolyMesh.instanceColor.clearUpdateRanges();

                lowPolyMesh.instanceColor.addUpdateRange(

                    0,

                    lowPolyInstanceIndex * 3

                );

                lowPolyMesh.instanceColor.needsUpdate =
                    true;

            }


            // =====================================
            // INVALIDATE RAYCASTING BOUNDING SPHERES
            // =====================================

            // Instance matrices change every frame.
            // Old bounding spheres must not be reused
            // when raycasting moving aircraft.

            detailedMesh.boundingSphere = null;

            lowPolyMesh.boundingSphere = null;


            if (detailedSample) {

                profiler.endStage();

            }


            // =====================================
            // FRAME RENDER STATISTICS
            // =====================================

            const renderedAircraftCount =

                detailedInstanceIndex +

                lowPolyInstanceIndex;


            const aircraftTriangleCount =

                detailedInstanceIndex *
                detailedTriangleCount +

                lowPolyInstanceIndex *
                lowPolyTriangleCount;


            const aircraftTrianglesWithoutLOD =

                renderedAircraftCount *

                detailedTriangleCount;


            const matrixUploadBytes =

                detailedMatrixUploadBytes +

                lowPolyMatrixUploadBytes;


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


            const matrixAllocatedBytes =

                detailedMesh.instanceMatrix
                    .array.byteLength +

                lowPolyMesh.instanceMatrix
                    .array.byteLength;


            // =====================================
            // VISIBILITY STATISTICS
            // =====================================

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


            // =====================================
            // LOD STATISTICS
            // =====================================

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


            // =====================================
            // MATRIX BUFFER STATISTICS
            // =====================================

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


            // =====================================
            // ADAPTIVE PREDICTION STATISTICS
            // =====================================

            predictionRenderStats.adaptivePredictionEnabled =
                ENABLE_ADAPTIVE_PREDICTION;


            predictionRenderStats.simulationTier =

                ENABLE_ADAPTIVE_PREDICTION

                    ? simulationPolicy.tier

                    : null;


            predictionRenderStats.simulationFrequencyHz =

                ENABLE_ADAPTIVE_PREDICTION

                    ? simulationPolicy.frequencyHz

                    : 0;


            predictionRenderStats.simulationIntervalMs =

                ENABLE_ADAPTIVE_PREDICTION

                    ? simulationPolicy.intervalSeconds *
                        1000

                    : 0;


            predictionRenderStats.processedAircraftCount =
                aircraftMap.size;


            predictionRenderStats.predictionCacheSize =
                predictionCache.size;


            predictionRenderStats.predictionRefreshCount =
                predictionRefreshCount;


            predictionRenderStats.predictionReuseCount =
                predictionReuseCount;


            predictionRenderStats.exactPredictionCount =
                exactPredictionCount;


            predictionRenderStats.interpolationCount =
                interpolationCount;


            // =====================================
            // COMPLETE CPU PROFILING
            // =====================================

            if (CPU_PROFILING_ENABLED) {

                recordAircraftCPUFrame();

            }


        } catch (error) {


            if (CPU_PROFILING_ENABLED) {

                resetAircraftCPUProfiling();

            }


            throw error;

        }


    }, AIRCRAFT_FRAME_PRIORITY);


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

                onClick={(event) =>

                    handleAircraftClick(

                        event,

                        detailedAircraftMapping.current

                    )

                }

            >

                <meshBasicMaterial
                    color="#ffffff"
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

                onClick={(event) =>

                    handleAircraftClick(

                        event,

                        lowPolyAircraftMapping.current

                    )

                }

            >

                <meshBasicMaterial
                    color="#ffffff"
                />

            </instancedMesh>

        </>

    );

}
