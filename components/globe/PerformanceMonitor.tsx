"use client";

import { useRef } from "react";

import { useFrame } from "@react-three/fiber";

import {
    aircraftRenderStats,
} from "@/lib/render-stats";

import {
    INSTANCE_MATRIX_BYTES,
} from "@/lib/instance-buffer";


// CONFIGURATION

const REPORT_INTERVAL_MS = 5000;


// INTERFACES

interface PerformanceMonitorProps {
    aircraftCount: number;
}


// PERFORMANCE MONITOR

export default function PerformanceMonitor({
    aircraftCount,
}: PerformanceMonitorProps) {


    // FRAME TIMING SAMPLES

    const frameTimesRef =
        useRef<number[]>([]);


    // LAST REPORT TIMESTAMP

    const lastReportRef =
        useRef<number>(0);


    // ACCUMULATED LOD TRANSITIONS

    const lodTransitionsRef =
        useRef<number>(0);


    // ACCUMULATED MATRIX TRANSFER STATISTICS

    const matrixUploadBytesRef =
        useRef<number>(0);

    const matrixFullUploadBytesRef =
        useRef<number>(0);


    // PERFORMANCE MONITORING LOOP

    useFrame(({ gl, camera }, delta) => {

        const currentTime =
            performance.now();


        // INITIALIZE REPORT TIMESTAMP

        if (lastReportRef.current === 0) {

            lastReportRef.current =
                currentTime;

            return;
        }


        // RECORD FRAME INTERVAL

        const frameTimeMs =
            delta * 1000;

        if (
            !Number.isFinite(frameTimeMs) ||
            frameTimeMs <= 0
        ) {
            return;
        }

        frameTimesRef.current.push(
            frameTimeMs
        );


        // ACCUMULATE LOD TRANSITIONS

        lodTransitionsRef.current +=
            aircraftRenderStats.lodTransitionCount;


        // ACCUMULATE MATRIX UPLOAD BYTES

        matrixUploadBytesRef.current +=
            aircraftRenderStats.matrixUploadBytes;

        matrixFullUploadBytesRef.current +=
            aircraftRenderStats.matrixFullUploadBytes;


        // CHECK REPORT INTERVAL

        const elapsedSinceReport =
            currentTime -
            lastReportRef.current;

        if (
            elapsedSinceReport <
            REPORT_INTERVAL_MS
        ) {
            return;
        }


        // FRAME SAMPLES

        const frameTimes =
            frameTimesRef.current;

        const sampleCount =
            frameTimes.length;

        if (sampleCount === 0) {
            return;
        }


        // CALCULATE FRAME TIMINGS

        let totalFrameTime = 0;

        let minFrameTime = Infinity;

        let maxFrameTime = 0;

        for (const time of frameTimes) {

            totalFrameTime += time;

            minFrameTime = Math.min(
                minFrameTime,
                time
            );

            maxFrameTime = Math.max(
                maxFrameTime,
                time
            );
        }


        // AVERAGE FRAME TIME

        const averageFrameTime =
            totalFrameTime / sampleCount;


        // AVERAGE FPS

        const averageFPS =
            1000 / averageFrameTime;


        // P95 FRAME TIME

        const sortedFrameTimes =
            [...frameTimes].sort(
                (a, b) => a - b
            );

        const p95Index = Math.max(
            0,
            Math.ceil(sampleCount * 0.95) - 1
        );

        const p95FrameTime =
            sortedFrameTimes[p95Index];


        // AIRCRAFT RENDER STATISTICS

        const {
            fetchedAircraftCount,

            occlusionCulledCount,
            frustumCulledCount,
            capacityCulledCount,

            renderedAircraftCount,

            lowPolyAircraftCount,
            detailedAircraftCount,

            lodTransitionCount,

            aircraftTriangleCount,
            aircraftTrianglesWithoutLOD,
            lodTrianglesSaved,

            lowPolyMatrixUploadBytes,
            detailedMatrixUploadBytes,

            matrixUploadBytes,
            matrixFullUploadBytes,
            matrixUploadBytesSaved,

            matrixAllocatedBytes,

            partialMatrixUploadEnabled,

        } = aircraftRenderStats;


        // VISIBILITY STATISTICS

        const totalVisibilityCulled =
            occlusionCulledCount +
            frustumCulledCount;


        const cullingEfficiency =
            fetchedAircraftCount > 0

                ? (
                    totalVisibilityCulled /
                    fetchedAircraftCount
                ) * 100

                : 0;


        const renderedPercentage =
            fetchedAircraftCount > 0

                ? (
                    renderedAircraftCount /
                    fetchedAircraftCount
                ) * 100

                : 0;


        // VISIBILITY COUNTER VALIDATION

        const countersValid =

            fetchedAircraftCount ===

            renderedAircraftCount +
            occlusionCulledCount +
            frustumCulledCount +
            capacityCulledCount;


        // LOD COUNTER VALIDATION

        const lodCountersValid =

            lowPolyAircraftCount +
            detailedAircraftCount ===

            renderedAircraftCount;


        // LOD DISTRIBUTION

        const lowPolyPercentage =
            renderedAircraftCount > 0

                ? (
                    lowPolyAircraftCount /
                    renderedAircraftCount
                ) * 100

                : 0;


        const detailedPercentage =
            renderedAircraftCount > 0

                ? (
                    detailedAircraftCount /
                    renderedAircraftCount
                ) * 100

                : 0;


        // LOD TRIANGLE REDUCTION

        const lodTriangleReduction =
            aircraftTrianglesWithoutLOD > 0

                ? (
                    lodTrianglesSaved /
                    aircraftTrianglesWithoutLOD
                ) * 100

                : 0;


        // TRIANGLE COUNTER VALIDATION

        const triangleCountersValid =

            aircraftTriangleCount +
            lodTrianglesSaved ===

            aircraftTrianglesWithoutLOD;


        // MATRIX UPLOAD REDUCTION

        const matrixUploadReduction =
            matrixFullUploadBytes > 0

                ? (
                    matrixUploadBytesSaved /
                    matrixFullUploadBytes
                ) * 100

                : 0;


        // VALIDATE MATRIX ACCOUNTING

        const expectedMatrixUploadBytes =
            partialMatrixUploadEnabled

                ? renderedAircraftCount *
                    INSTANCE_MATRIX_BYTES

                : matrixFullUploadBytes;


        const matrixCountersValid =

            lowPolyMatrixUploadBytes +
            detailedMatrixUploadBytes ===
            matrixUploadBytes

            &&

            matrixUploadBytes +
            matrixUploadBytesSaved ===
            matrixFullUploadBytes

            &&

            matrixUploadBytes ===
            expectedMatrixUploadBytes

            &&

            matrixUploadBytes >= 0

            &&

            matrixUploadBytesSaved >= 0

            &&

            matrixFullUploadBytes <=
            matrixAllocatedBytes;


        // INTERVAL TRANSFER STATISTICS

        const intervalUploadBytes =
            matrixUploadBytesRef.current;

        const intervalFullUploadBytes =
            matrixFullUploadBytesRef.current;

        const intervalBytesSaved =
            intervalFullUploadBytes -
            intervalUploadBytes;


        const intervalSeconds =
            elapsedSinceReport / 1000;


        // ESTIMATED BANDWIDTH
        //
        // Decimal MB: 1 MB = 1,000,000 bytes

        const estimatedMatrixUploadMBps =
            intervalUploadBytes /
            intervalSeconds /
            1_000_000;


        const estimatedFullUploadMBps =
            intervalFullUploadBytes /
            intervalSeconds /
            1_000_000;


        const estimatedMatrixSavedMBps =
            intervalBytesSaved /
            intervalSeconds /
            1_000_000;


        const intervalUploadReduction =
            intervalFullUploadBytes > 0

                ? (
                    intervalBytesSaved /
                    intervalFullUploadBytes
                ) * 100

                : 0;


        // CAMERA STATISTICS

        const cameraDistance =
            camera.position.length();


        // WEBGL STATISTICS

        const renderInfo =
            gl.info.render;

        const memoryInfo =
            gl.info.memory;


        // PERFORMANCE REPORT

        console.groupCollapsed(
            `[Performance] ${averageFPS.toFixed(1)} FPS`
        );


        console.table({

            // AIRCRAFT DATA

            aircraftCount,

            fetchedAircraftCount,


            // VISIBILITY CULLING

            occlusionCulledCount,

            frustumCulledCount,

            capacityCulledCount,

            renderedAircraftCount,

            totalVisibilityCulled,

            cullingEfficiency:
                `${cullingEfficiency.toFixed(2)}%`,

            renderedPercentage:
                `${renderedPercentage.toFixed(2)}%`,

            countersValid,


            // LEVEL OF DETAIL

            lowPolyAircraftCount,

            detailedAircraftCount,

            lowPolyPercentage:
                `${lowPolyPercentage.toFixed(2)}%`,

            detailedPercentage:
                `${detailedPercentage.toFixed(2)}%`,

            lodTransitionCount,

            lodTransitionsInInterval:
                lodTransitionsRef.current,

            lodCountersValid,


            // AIRCRAFT GEOMETRY

            aircraftTriangleCount,

            aircraftTrianglesWithoutLOD,

            lodTrianglesSaved,

            lodTriangleReduction:
                `${lodTriangleReduction.toFixed(2)}%`,

            triangleCountersValid,


            // INSTANCE BUFFER UPLOADS

            partialMatrixUploadEnabled,

            matrixAllocatedBytes,

            lowPolyMatrixUploadBytes,

            detailedMatrixUploadBytes,

            matrixUploadBytes,

            matrixFullUploadBytes,

            matrixUploadBytesSaved,

            matrixUploadReduction:
                `${matrixUploadReduction.toFixed(2)}%`,

            matrixCountersValid,


            // INTERVAL BUFFER TRANSFERS

            matrixUploadedMBInInterval:
                (
                    intervalUploadBytes /
                    1_000_000
                ).toFixed(2),

            matrixSavedMBInInterval:
                (
                    intervalBytesSaved /
                    1_000_000
                ).toFixed(2),

            estimatedMatrixUploadMBps:
                estimatedMatrixUploadMBps.toFixed(2),

            estimatedFullUploadMBps:
                estimatedFullUploadMBps.toFixed(2),

            estimatedMatrixSavedMBps:
                estimatedMatrixSavedMBps.toFixed(2),

            intervalUploadReduction:
                `${intervalUploadReduction.toFixed(2)}%`,


            // CAMERA

            cameraDistance:
                cameraDistance.toFixed(3),


            // FRAME PERFORMANCE

            samples: sampleCount,

            averageFPS:
                averageFPS.toFixed(2),

            averageFrameTimeMs:
                averageFrameTime.toFixed(2),

            p95FrameTimeMs:
                p95FrameTime.toFixed(2),

            minFrameTimeMs:
                minFrameTime.toFixed(2),

            maxFrameTimeMs:
                maxFrameTime.toFixed(2),


            // GPU GEOMETRY WORKLOAD

            drawCalls:
                renderInfo.calls,

            triangles:
                renderInfo.triangles,

            points:
                renderInfo.points,

            lines:
                renderInfo.lines,


            // GPU RESOURCE COUNTS

            geometries:
                memoryInfo.geometries,

            textures:
                memoryInfo.textures,


            // DISPLAY CONFIGURATION

            devicePixelRatio:
                gl.getPixelRatio(),

        });


        // VALIDATE COUNTERS

        if (!countersValid) {

            console.warn(
                "[Performance] Visibility counter mismatch"
            );

        }

        if (!lodCountersValid) {

            console.warn(
                "[Performance] LOD counter mismatch"
            );

        }

        if (!triangleCountersValid) {

            console.warn(
                "[Performance] Triangle counter mismatch"
            );

        }

        if (!matrixCountersValid) {

            console.warn(
                "[Performance] Matrix buffer counter mismatch"
            );

        }


        console.groupEnd();


        // RESET REPORTING STATE

        frameTimesRef.current.length = 0;

        lodTransitionsRef.current = 0;

        matrixUploadBytesRef.current = 0;

        matrixFullUploadBytesRef.current = 0;

        lastReportRef.current = currentTime;

    });


    return null;

}