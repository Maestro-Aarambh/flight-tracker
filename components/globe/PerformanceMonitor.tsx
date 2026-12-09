"use client";

import { useRef } from "react";

import { useFrame } from "@react-three/fiber";

import {
    aircraftRenderStats,
} from "@/lib/render-stats";

import {
    INSTANCE_MATRIX_BYTES,
} from "@/lib/instance-buffer";

import {
    CPU_PROFILE_STAGES,
} from "@/lib/cpu-profiler";

import {
    CPU_PROFILING_ENABLED,
    CPU_PROFILE_SAMPLE_INTERVAL,
    CPU_PROFILE_AIRCRAFT_STRIDE,
    aircraftCPUProfileAccumulator,
} from "@/lib/cpu-profile-runtime";

import {
    estimateFullStageTimeMs,
    isFrameLevelProfileStage,
} from "@/lib/aircraft-profile-sampling";


// =============================================
// CONFIGURATION
// =============================================

const REPORT_INTERVAL_MS = 5000;

const TARGET_FPS = 60;

const TARGET_FRAME_BUDGET_MS =
    1000 / TARGET_FPS;


// =============================================
// INTERFACES
// =============================================

interface PerformanceMonitorProps {

    aircraftCount: number;

}


// =============================================
// PERFORMANCE MONITOR
// =============================================

export default function PerformanceMonitor({
    aircraftCount,
}: PerformanceMonitorProps) {


    // FRAME TIMING STORAGE

    const frameTimesRef =
        useRef<number[]>([]);

    const lastReportRef =
        useRef<number>(0);


    // LOD INTERVAL STATISTICS

    const lodTransitionsRef =
        useRef<number>(0);


    // MATRIX TRANSFER ACCUMULATORS

    const matrixUploadBytesRef =
        useRef<number>(0);

    const matrixFullUploadBytesRef =
        useRef<number>(0);


    // =========================================
    // PERFORMANCE MONITORING LOOP
    // =========================================

    useFrame(({ gl, camera }, delta) => {


        const currentTime =
            performance.now();


        // INITIALIZE REPORTING INTERVAL

        if (lastReportRef.current === 0) {

            lastReportRef.current =
                currentTime;


            if (CPU_PROFILING_ENABLED) {

                aircraftCPUProfileAccumulator.reset();

            }

            return;

        }


        // =====================================
        // RECORD FRAME INTERVAL
        // =====================================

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

            aircraftRenderStats
                .lodTransitionCount;


        // ACCUMULATE MATRIX UPLOADS

        matrixUploadBytesRef.current +=

            aircraftRenderStats
                .matrixUploadBytes;


        matrixFullUploadBytesRef.current +=

            aircraftRenderStats
                .matrixFullUploadBytes;


        // =====================================
        // CHECK REPORT INTERVAL
        // =====================================

        const elapsedSinceReport =

            currentTime -

            lastReportRef.current;


        if (
            elapsedSinceReport <
            REPORT_INTERVAL_MS
        ) {

            return;

        }


        // =====================================
        // FRAME TIMING STATISTICS
        // =====================================

        const frameTimes =
            frameTimesRef.current;


        const sampleCount =
            frameTimes.length;


        if (sampleCount === 0) {

            return;

        }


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


        const averageFrameTime =

            totalFrameTime /

            sampleCount;


        const averageFPS =

            1000 /

            averageFrameTime;


        // P95 FRAME INTERVAL
        //
        // Sort in place because the samples
        // are cleared after each report.

        frameTimes.sort(

            (a, b) => a - b

        );


        const p95Index =

            Math.ceil(sampleCount * 0.95) - 1;


        const p95FrameTime =

            frameTimes[p95Index];


        // =====================================
        // AIRCRAFT RENDER STATISTICS
        // =====================================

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


        // =====================================
        // VISIBILITY STATISTICS
        // =====================================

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


        // VALIDATE VISIBILITY COUNTERS

        const countersValid =

            fetchedAircraftCount ===

            renderedAircraftCount +

            occlusionCulledCount +

            frustumCulledCount +

            capacityCulledCount;


        // =====================================
        // LOD STATISTICS
        // =====================================

        const lodCountersValid =

            lowPolyAircraftCount +

            detailedAircraftCount ===

            renderedAircraftCount;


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


        // =====================================
        // TRIANGLE STATISTICS
        // =====================================

        const lodTriangleReduction =

            aircraftTrianglesWithoutLOD > 0

                ? (

                    lodTrianglesSaved /

                    aircraftTrianglesWithoutLOD

                ) * 100

                : 0;


        const triangleCountersValid =

            aircraftTriangleCount +

            lodTrianglesSaved ===

            aircraftTrianglesWithoutLOD;


        // =====================================
        // MATRIX BUFFER STATISTICS
        // =====================================

        const matrixUploadReduction =

            matrixFullUploadBytes > 0

                ? (

                    matrixUploadBytesSaved /

                    matrixFullUploadBytes

                ) * 100

                : 0;


        // EXPECTED MATRIX PAYLOAD

        const expectedMatrixUploadBytes =

            partialMatrixUploadEnabled

                ? renderedAircraftCount *

                    INSTANCE_MATRIX_BYTES

                : matrixFullUploadBytes;


        // VALIDATE MATRIX ACCOUNTING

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


        // =====================================
        // INTERVAL MATRIX STATISTICS
        // =====================================

        const intervalUploadBytes =

            matrixUploadBytesRef.current;


        const intervalFullUploadBytes =

            matrixFullUploadBytesRef.current;


        const intervalBytesSaved =

            intervalFullUploadBytes -

            intervalUploadBytes;


        const intervalSeconds =

            elapsedSinceReport / 1000;


        // ESTIMATED MATRIX TRANSFER RATES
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


        // =====================================
        // CPU PROFILE REPORT
        // =====================================

        const cpuSummary =

            CPU_PROFILING_ENABLED

                ? aircraftCPUProfileAccumulator

                    .summarizeAndReset()

                : null;


        // CPU SAMPLE COUNTS

        const cpuNormalSamples =

            cpuSummary?.normalFrames.samples ?? 0;


        const cpuDetailedSamples =

            cpuSummary?.detailedFrames.samples ?? 0;


        const cpuProfiledFrames =

            cpuSummary?.totalFrames ?? 0;


        // =====================================
        // ORDINARY FRAME CPU TIMINGS
        // =====================================

        const cpuAverageTimeMs =

            cpuSummary?.normalFrames

                .averageTimeMs ?? 0;


        const cpuP95TimeMs =

            cpuSummary?.normalFrames

                .p95TimeMs ?? 0;


        const cpuMinTimeMs =

            cpuSummary?.normalFrames

                .minTimeMs ?? 0;


        const cpuMaxTimeMs =

            cpuSummary?.normalFrames

                .maxTimeMs ?? 0;


        // =====================================
        // DETAILED FRAME CPU TIMINGS
        // =====================================

        const cpuDetailedAverageTimeMs =

            cpuSummary?.detailedFrames

                .averageTimeMs ?? 0;


        const cpuDetailedP95TimeMs =

            cpuSummary?.detailedFrames

                .p95TimeMs ?? 0;


        const cpuDetailedMaxTimeMs =

            cpuSummary?.detailedFrames

                .maxTimeMs ?? 0;


        // =====================================
        // MEASURED STAGE TIME
        // =====================================

        const cpuAverageMeasuredStageMs =

            cpuSummary?.averageMeasuredStageTimeMs

            ?? 0;


        // Includes normal processing of aircraft
        // outside the sampled subset, bookkeeping
        // and instrumentation overhead.

        const cpuAverageUninstrumentedAndOverheadMs =

            cpuSummary?.averageUnattributedTimeMs

            ?? 0;


        // =====================================
        // ROTATING AIRCRAFT SAMPLING STATISTICS
        // =====================================

        const cpuAircraftSamplingPercentage =

            100 /

            CPU_PROFILE_AIRCRAFT_STRIDE;


        // Prediction executes once for every
        // instrumented aircraft in the current
        // rendering pipeline.

        const sampledAircraftPerFrame =

            cpuSummary?.stages.prediction

                .averageCallsPerFrame ?? 0;


        const totalSampledAircraft =

            cpuSummary?.stages.prediction

                .totalCalls ?? 0;


        // =====================================
        // PROFILING OVERHEAD INDICATORS
        // =====================================

        const detailedToNormalTimeRatio =

            cpuNormalSamples > 0 &&

            cpuDetailedSamples > 0 &&

            cpuAverageTimeMs > 0

                ? cpuDetailedAverageTimeMs /

                    cpuAverageTimeMs

                : null;


        const detailedToNormalDifferenceMs =

            cpuNormalSamples > 0 &&

            cpuDetailedSamples > 0

                ? cpuDetailedAverageTimeMs -

                    cpuAverageTimeMs

                : null;


        // =====================================
        // CPU FRAME BUDGET
        // =====================================

        const cpuFrameBudgetUsage =

            cpuAverageTimeMs /

            TARGET_FRAME_BUDGET_MS *

            100;


        const cpuFrameIntervalShare =

            averageFrameTime > 0

                ? (

                    cpuAverageTimeMs /

                    averageFrameTime

                ) * 100

                : 0;


        // =====================================
        // CPU SAMPLE ACCOUNTING
        // =====================================

        const cpuSampleAccountingValid =

            cpuProfiledFrames ===

            cpuNormalSamples +

            cpuDetailedSamples;


        // =====================================
        // CAMERA STATISTICS
        // =====================================

        const cameraDistance =

            camera.position.length();


        // =====================================
        // WEBGL STATISTICS
        // =====================================

        const renderInfo =

            gl.info.render;


        const memoryInfo =

            gl.info.memory;


        // =====================================
        // MAIN PERFORMANCE REPORT
        // =====================================

        console.groupCollapsed(

            `[Performance] ${
                averageFPS.toFixed(1)
            } FPS` +

            (

                CPU_PROFILING_ENABLED &&

                cpuNormalSamples > 0

                    ? ` | Aircraft CPU: ${
                        cpuAverageTimeMs.toFixed(2)
                    } ms`

                    : ""

            )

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


            // GEOMETRY WORKLOAD

            aircraftTriangleCount,

            aircraftTrianglesWithoutLOD,

            lodTrianglesSaved,

            lodTriangleReduction:

                `${lodTriangleReduction.toFixed(2)}%`,

            triangleCountersValid,


            // MATRIX BUFFER UPLOADS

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


            // INTERVAL MATRIX TRANSFERS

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


            // CPU PROFILING CONFIGURATION

            cpuProfilingEnabled:

                CPU_PROFILING_ENABLED,


            cpuProfileSampleInterval:

                CPU_PROFILE_SAMPLE_INTERVAL,


            cpuAircraftSamplingStride:

                CPU_PROFILE_AIRCRAFT_STRIDE,


            cpuAircraftSamplingPercentage:

                `${cpuAircraftSamplingPercentage.toFixed(2)}%`,


            // CPU PROFILING SAMPLE COUNTS

            cpuProfiledFrames,

            cpuNormalSamples,

            cpuDetailedSamples,


            cpuSampleAccountingValid:

                CPU_PROFILING_ENABLED

                    ? cpuSampleAccountingValid

                    : "Disabled",


            // AIRCRAFT SUBSET STATISTICS

            cpuSampledAircraftPerDetailedFrame:

                cpuDetailedSamples > 0

                    ? sampledAircraftPerFrame.toFixed(1)

                    : "N/A",


            cpuTotalSampledAircraft:

                totalSampledAircraft,


            // ORDINARY FRAME CPU TIMINGS

            cpuAverageTimeMs:

                cpuNormalSamples > 0

                    ? cpuAverageTimeMs.toFixed(3)

                    : "N/A",


            cpuP95TimeMs:

                cpuNormalSamples > 0

                    ? cpuP95TimeMs.toFixed(3)

                    : "N/A",


            cpuMinTimeMs:

                cpuNormalSamples > 0

                    ? cpuMinTimeMs.toFixed(3)

                    : "N/A",


            cpuMaxTimeMs:

                cpuNormalSamples > 0

                    ? cpuMaxTimeMs.toFixed(3)

                    : "N/A",


            // DETAILED FRAME CPU TIMINGS

            cpuDetailedAverageTimeMs:

                cpuDetailedSamples > 0

                    ? cpuDetailedAverageTimeMs.toFixed(3)

                    : "N/A",


            cpuDetailedP95TimeMs:

                cpuDetailedSamples > 0

                    ? cpuDetailedP95TimeMs.toFixed(3)

                    : "N/A",


            cpuDetailedMaxTimeMs:

                cpuDetailedSamples > 0

                    ? cpuDetailedMaxTimeMs.toFixed(3)

                    : "N/A",


            cpuAverageMeasuredStageMs:

                cpuDetailedSamples > 0

                    ? cpuAverageMeasuredStageMs.toFixed(3)

                    : "N/A",


            cpuAverageUninstrumentedAndOverheadMs:

                cpuDetailedSamples > 0

                    ? cpuAverageUninstrumentedAndOverheadMs
                        .toFixed(3)

                    : "N/A",


            // PROFILING OVERHEAD INDICATORS

            cpuDetailedToNormalTimeRatio:

                detailedToNormalTimeRatio !== null

                    ? detailedToNormalTimeRatio.toFixed(3)

                    : "N/A",


            cpuDetailedToNormalDifferenceMs:

                detailedToNormalDifferenceMs !== null

                    ? detailedToNormalDifferenceMs.toFixed(3)

                    : "N/A",


            // CPU FRAME BUDGET

            targetFPS:

                TARGET_FPS,


            targetFrameBudgetMs:

                TARGET_FRAME_BUDGET_MS.toFixed(3),


            cpuFrameBudgetUsage:

                cpuNormalSamples > 0

                    ? `${cpuFrameBudgetUsage.toFixed(2)}%`

                    : "N/A",


            cpuFrameIntervalShare:

                cpuNormalSamples > 0

                    ? `${cpuFrameIntervalShare.toFixed(2)}%`

                    : "N/A",


            // CAMERA STATISTICS

            cameraDistance:

                cameraDistance.toFixed(3),


            // FRAME PERFORMANCE

            samples:

                sampleCount,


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


            // WEBGL RENDER STATISTICS

            drawCalls:

                renderInfo.calls,


            triangles:

                renderInfo.triangles,


            points:

                renderInfo.points,


            lines:

                renderInfo.lines,


            // WEBGL RESOURCE COUNTS

            geometries:

                memoryInfo.geometries,


            textures:

                memoryInfo.textures,


            // DISPLAY CONFIGURATION

            devicePixelRatio:

                gl.getPixelRatio(),

        });


        // =====================================
        // DETAILED CPU STAGE REPORT
        // =====================================

        if (
            cpuSummary &&
            cpuDetailedSamples > 0
        ) {


            // BUILD SAMPLED AND ESTIMATED ROWS

            const stageRows =

                CPU_PROFILE_STAGES.map(
                    (stage) => {


                        const summary =

                            cpuSummary.stages[stage];


                        const frameLevel =

                            isFrameLevelProfileStage(

                                stage

                            );


                        // Frame-level stages are
                        // already measured completely.
                        //
                        // Aircraft-level stages require
                        // extrapolation.

                        const estimatedFullTimeMs =

                            estimateFullStageTimeMs(

                                stage,

                                summary.averageTimePerFrameMs,

                                CPU_PROFILE_AIRCRAFT_STRIDE

                            );


                        return {

                            stage,

                            frameLevel,

                            ...summary,

                            estimatedFullTimeMs,

                        };

                    }
                );


            // ESTIMATED TOTAL STAGE TIME

            const estimatedTotalStageTimeMs =

                stageRows.reduce(

                    (total, row) =>

                        total +

                        row.estimatedFullTimeMs,

                    0

                );


            // SORT BY ESTIMATED STAGE COST

            stageRows.sort(

                (a, b) =>

                    b.estimatedFullTimeMs -

                    a.estimatedFullTimeMs

            );


            // OPEN DETAILED CPU REPORT

            console.groupCollapsed(

                `[CPU Stages] ${
                    cpuDetailedSamples
                } detailed samples | ` +

                `1 in ${
                    CPU_PROFILE_AIRCRAFT_STRIDE
                } aircraft`

            );


            // =================================
            // INDIVIDUAL CPU STAGE STATISTICS
            // =================================

            console.table(

                stageRows.map(
                    (row) => {


                        const estimatedStageShare =

                            estimatedTotalStageTimeMs > 0

                                ? (

                                    row.estimatedFullTimeMs /

                                    estimatedTotalStageTimeMs

                                ) * 100

                                : 0;


                        return {


                            stage:

                                row.stage,


                            samplingMode:

                                row.frameLevel

                                    ? "Full"

                                    : "Subset",


                            sampledAverageTimeMs:

                                row.averageTimePerFrameMs

                                    .toFixed(3),


                            estimatedFullTimeMs:

                                row.estimatedFullTimeMs

                                    .toFixed(3),


                            sampledAverageCalls:

                                row.averageCallsPerFrame

                                    .toFixed(1),


                            sampledTimePerCallUs:

                                row.totalCalls > 0

                                    ? (

                                        row.averageTimePerCallMs *

                                        1000

                                    ).toFixed(3)

                                    : "N/A",


                            totalSampledTimeMs:

                                row.totalTimeMs

                                    .toFixed(3),


                            totalSampledCalls:

                                row.totalCalls,


                            sampledStageShare:

                                `${
                                    row.percentageOfStageTime
                                        .toFixed(2)
                                }%`,


                            estimatedStageShare:

                                `${
                                    estimatedStageShare
                                        .toFixed(2)
                                }%`,

                        };

                    }
                )

            );


            // =================================
            // DETAILED PROFILE SUMMARY
            // =================================

            console.table({


                detailedSamples:

                    cpuDetailedSamples,


                aircraftSamplingStride:

                    CPU_PROFILE_AIRCRAFT_STRIDE,


                configuredSamplingPercentage:

                    `${cpuAircraftSamplingPercentage.toFixed(2)}%`,


                sampledAircraftPerFrame:

                    sampledAircraftPerFrame.toFixed(1),


                totalSampledAircraft,


                averageNormalCPUTimeMs:

                    cpuNormalSamples > 0

                        ? cpuAverageTimeMs.toFixed(3)

                        : "N/A",


                averageDetailedCPUTimeMs:

                    cpuDetailedAverageTimeMs.toFixed(3),


                averageMeasuredStageTimeMs:

                    cpuAverageMeasuredStageMs.toFixed(3),


                estimatedFullStageTimeMs:

                    estimatedTotalStageTimeMs.toFixed(3),


                averageUninstrumentedAndOverheadMs:

                    cpuAverageUninstrumentedAndOverheadMs
                        .toFixed(3),


                detailedToNormalTimeRatio:

                    detailedToNormalTimeRatio !== null

                        ? detailedToNormalTimeRatio.toFixed(3)

                        : "N/A",


                detailedToNormalDifferenceMs:

                    detailedToNormalDifferenceMs !== null

                        ? detailedToNormalDifferenceMs.toFixed(3)

                        : "N/A",

            });


            // =================================
            // PROFILING LIMITATIONS
            // =================================

            console.info(

                "[CPU Profiler] Aircraft stage estimates " +

                "are extrapolated from rotating subsets. " +

                "They include instrumentation overhead " +

                "and are not exact ordinary-frame costs."

            );


            // Warn when the number of detailed
            // frame samples is relatively small.

            if (cpuDetailedSamples < 10) {

                console.info(

                    "[CPU Profiler] Limited detailed " +

                    "sample count. Compare multiple " +

                    "reporting intervals before " +

                    "drawing conclusions."

                );

            }


            console.groupEnd();


        } else if (CPU_PROFILING_ENABLED) {


            console.info(

                "[CPU Profiler] No detailed samples " +

                "collected during this interval."

            );

        }


        // =====================================
        // VALIDATE VISIBILITY COUNTERS
        // =====================================

        if (!countersValid) {

            console.warn(

                "[Performance] Visibility counter mismatch"

            );

        }


        // =====================================
        // VALIDATE LOD COUNTERS
        // =====================================

        if (!lodCountersValid) {

            console.warn(

                "[Performance] LOD counter mismatch"

            );

        }


        // =====================================
        // VALIDATE TRIANGLE COUNTERS
        // =====================================

        if (!triangleCountersValid) {

            console.warn(

                "[Performance] Triangle counter mismatch"

            );

        }


        // =====================================
        // VALIDATE MATRIX COUNTERS
        // =====================================

        if (!matrixCountersValid) {

            console.warn(

                "[Performance] Matrix buffer counter mismatch"

            );

        }


        // =====================================
        // VALIDATE CPU SAMPLE ACCOUNTING
        // =====================================

        if (
            CPU_PROFILING_ENABLED &&
            !cpuSampleAccountingValid
        ) {

            console.warn(

                "[Performance] CPU sample accounting mismatch"

            );

        }


        // CLOSE MAIN PERFORMANCE REPORT

        console.groupEnd();


        // =====================================
        // RESET REPORTING STATE
        // =====================================

        frameTimesRef.current.length = 0;

        lodTransitionsRef.current = 0;

        matrixUploadBytesRef.current = 0;

        matrixFullUploadBytesRef.current = 0;

        lastReportRef.current = currentTime;

    });


    return null;

}