"use client";

import {
    useRef,
} from "react";

import {
    useFrame,
} from "@react-three/fiber";

import {
    aircraftRenderStats,
} from "@/lib/render-stats";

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
    isFrameLevelProfileStage,
    estimateFullStageTimeMs,
} from "@/lib/aircraft-profile-sampling";

import {
    predictionRenderStats,
} from "@/lib/prediction-render-stats";

import {
    PredictionStatsAccumulator,
    validatePredictionFrame,
} from "@/lib/prediction-stats-accumulator";


// =============================================
// CONFIGURATION
// =============================================

const REPORT_INTERVAL_MS = 5000;

const TARGET_FPS = 60;

const TARGET_FRAME_BUDGET_MS =
    1000 / TARGET_FPS;

const BYTES_PER_MB = 1_000_000;

const INSTANCE_MATRIX_BYTES =
    16 * Float32Array.BYTES_PER_ELEMENT;

const PERFORMANCE_MONITOR_PRIORITY = 0;


// =============================================
// INTERFACES
// =============================================

interface PerformanceMonitorProps {

    aircraftCount: number;

}


// =============================================
// FORMATTING UTILITIES
// =============================================

function percentage(
    numerator: number,
    denominator: number
): number {

    return denominator > 0

        ? numerator / denominator * 100

        : 0;

}


function formatPercentage(
    value: number
): string {

    return `${value.toFixed(2)}%`;

}


function bytesToMB(
    bytes: number
): number {

    return bytes / BYTES_PER_MB;

}


// =============================================
// PERFORMANCE MONITOR
// =============================================

export default function PerformanceMonitor({
    aircraftCount,
}: PerformanceMonitorProps) {


    // FRAME TIMING STATE

    const frameTimesRef =
        useRef<number[]>([]);

    const lastReportTimeRef =
        useRef<number | null>(null);


    // LOD TRANSITION ACCUMULATION

    const lodTransitionsRef =
        useRef(0);


    // MATRIX BUFFER ACCUMULATION

    const matrixUploadedBytesRef =
        useRef(0);

    const matrixFullUploadBytesRef =
        useRef(0);


    // =========================================
    // PERSISTENT PREDICTION ACCUMULATOR
    // =========================================

    const predictionAccumulatorRef =
        useRef<PredictionStatsAccumulator | null>(
            null
        );


    if (predictionAccumulatorRef.current === null) {

        predictionAccumulatorRef.current =
            new PredictionStatsAccumulator();

    }


    const predictionAccumulator =
        predictionAccumulatorRef.current;


    // =========================================
    // PERFORMANCE SAMPLING LOOP
    // =========================================

    useFrame(({ gl, camera }, delta) => {


        const now =
            performance.now();


        // =====================================
        // INITIALIZE REPORTING INTERVAL
        // =====================================

        if (lastReportTimeRef.current === null) {


            lastReportTimeRef.current =
                now;


            frameTimesRef.current.length = 0;

            lodTransitionsRef.current = 0;

            matrixUploadedBytesRef.current = 0;

            matrixFullUploadBytesRef.current = 0;


            predictionAccumulator.reset();


            if (CPU_PROFILING_ENABLED) {

                aircraftCPUProfileAccumulator.reset();

            }

            return;

        }


        // =====================================
        // VALIDATE FRAME TIMING
        // =====================================

        const frameTimeMs =
            delta * 1000;


        if (

            !Number.isFinite(frameTimeMs) ||

            frameTimeMs <= 0

        ) {

            return;

        }


        // RECORD FRAME DURATION

        frameTimesRef.current.push(
            frameTimeMs
        );


        // =====================================
        // ACCUMULATE RENDER STATISTICS
        // =====================================

        lodTransitionsRef.current +=

            aircraftRenderStats.lodTransitionCount;


        matrixUploadedBytesRef.current +=

            aircraftRenderStats.matrixUploadBytes;


        matrixFullUploadBytesRef.current +=

            aircraftRenderStats.matrixFullUploadBytes;


        // =====================================
        // ACCUMULATE PREDICTION STATISTICS
        // =====================================

        predictionAccumulator.record(
            predictionRenderStats
        );


        // =====================================
        // CHECK REPORTING INTERVAL
        // =====================================

        const elapsedMs =

            now -

            lastReportTimeRef.current;


        if (elapsedMs < REPORT_INTERVAL_MS) {

            return;

        }


        const elapsedSeconds =
            elapsedMs / 1000;


        // =====================================
        // FRAME TIMING STATISTICS
        // =====================================

        const frameTimes =
            frameTimesRef.current;


        const frameCount =
            frameTimes.length;


        if (frameCount === 0) {

            return;

        }


        let totalFrameTimeMs = 0;


        for (let i = 0; i < frameCount; i++) {

            totalFrameTimeMs +=
                frameTimes[i];

        }


        const averageFrameTimeMs =

            totalFrameTimeMs /

            frameCount;


        const averageFPS =

            averageFrameTimeMs > 0

                ? 1000 / averageFrameTimeMs

                : 0;


        // SORT FRAME TIMES FOR PERCENTILES

        frameTimes.sort(
            (a, b) => a - b
        );


        const p95Index = Math.max(

            0,

            Math.ceil(frameCount * 0.95) - 1

        );


        const p95FrameTimeMs =
            frameTimes[p95Index];


        const minFrameTimeMs =
            frameTimes[0];


        const maxFrameTimeMs =
            frameTimes[frameCount - 1];


        // =====================================
        // READ CURRENT RENDER STATISTICS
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

            partialMatrixUploadEnabled,

            matrixAllocatedBytes,

            lowPolyMatrixUploadBytes,

            detailedMatrixUploadBytes,

            matrixUploadBytes,

            matrixFullUploadBytes,

            matrixUploadBytesSaved,

        } = aircraftRenderStats;


        // =====================================
        // VISIBILITY STATISTICS
        // =====================================

        const totalVisibilityCulled =

            occlusionCulledCount +

            frustumCulledCount;


        const cullingEfficiency =
            percentage(

                totalVisibilityCulled,

                fetchedAircraftCount

            );


        const renderedPercentage =
            percentage(

                renderedAircraftCount,

                fetchedAircraftCount

            );


        const countersValid =

            fetchedAircraftCount ===

                renderedAircraftCount +

                occlusionCulledCount +

                frustumCulledCount +

                capacityCulledCount;


        // =====================================
        // LOD STATISTICS
        // =====================================

        const lowPolyPercentage =
            percentage(

                lowPolyAircraftCount,

                renderedAircraftCount

            );


        const detailedPercentage =
            percentage(

                detailedAircraftCount,

                renderedAircraftCount

            );


        const lodCountersValid =

            lowPolyAircraftCount +

            detailedAircraftCount ===

                renderedAircraftCount;


        // =====================================
        // TRIANGLE STATISTICS
        // =====================================

        const lodTriangleReduction =
            percentage(

                lodTrianglesSaved,

                aircraftTrianglesWithoutLOD

            );


        const triangleCountersValid =

            aircraftTriangleCount >= 0 &&

            lodTrianglesSaved >= 0 &&

            aircraftTriangleCount +

                lodTrianglesSaved ===

                    aircraftTrianglesWithoutLOD;


        // =====================================
        // MATRIX BUFFER STATISTICS
        // =====================================

        const matrixUploadReduction =
            percentage(

                matrixUploadBytesSaved,

                matrixFullUploadBytes

            );


        const expectedMatrixUploadBytes =

            partialMatrixUploadEnabled

                ? renderedAircraftCount *
                    INSTANCE_MATRIX_BYTES

                : matrixFullUploadBytes;


        const matrixCountersValid =

            lowPolyMatrixUploadBytes +

                detailedMatrixUploadBytes ===

                    matrixUploadBytes &&

            matrixUploadBytes +

                matrixUploadBytesSaved ===

                    matrixFullUploadBytes &&

            matrixUploadBytes ===

                expectedMatrixUploadBytes &&

            matrixUploadBytes >= 0 &&

            matrixUploadBytesSaved >= 0 &&

            matrixFullUploadBytes <=

                matrixAllocatedBytes;


        // =====================================
        // MATRIX UPLOAD INTERVAL STATISTICS
        // =====================================

        const intervalUploadedBytes =
            matrixUploadedBytesRef.current;


        const intervalFullUploadBytes =
            matrixFullUploadBytesRef.current;


        const intervalSavedBytes =

            intervalFullUploadBytes -

            intervalUploadedBytes;


        const matrixUploadedMBInInterval =
            bytesToMB(
                intervalUploadedBytes
            );


        const matrixSavedMBInInterval =
            bytesToMB(
                intervalSavedBytes
            );


        const estimatedMatrixUploadMBps =

            matrixUploadedMBInInterval /

            elapsedSeconds;


        const estimatedFullUploadMBps =

            bytesToMB(
                intervalFullUploadBytes
            ) /

            elapsedSeconds;


        const estimatedMatrixSavedMBps =

            matrixSavedMBInInterval /

            elapsedSeconds;


        const intervalUploadReduction =
            percentage(

                intervalSavedBytes,

                intervalFullUploadBytes

            );


        // =====================================
        // CPU PROFILING SUMMARY
        // =====================================

        const cpuSummary =

            CPU_PROFILING_ENABLED

                ? aircraftCPUProfileAccumulator
                    .summarizeAndReset()

                : null;


        const cpuNormalSamples =

            cpuSummary?.normalFrames.samples ?? 0;


        const cpuDetailedSamples =

            cpuSummary?.detailedFrames.samples ?? 0;


        const cpuProfiledFrames =

            cpuSummary?.totalFrames ?? 0;


        const cpuAverageTimeMs =

            cpuSummary?.normalFrames.averageTimeMs
                ?? 0;


        const cpuP95TimeMs =

            cpuSummary?.normalFrames.p95TimeMs
                ?? 0;


        const cpuMinTimeMs =

            cpuSummary?.normalFrames.minTimeMs
                ?? 0;


        const cpuMaxTimeMs =

            cpuSummary?.normalFrames.maxTimeMs
                ?? 0;


        const cpuDetailedAverageTimeMs =

            cpuSummary?.detailedFrames.averageTimeMs
                ?? 0;


        const cpuDetailedP95TimeMs =

            cpuSummary?.detailedFrames.p95TimeMs
                ?? 0;


        const cpuDetailedMaxTimeMs =

            cpuSummary?.detailedFrames.maxTimeMs
                ?? 0;


        const cpuAverageMeasuredStageMs =

            cpuSummary?.averageMeasuredStageTimeMs
                ?? 0;


        const cpuAverageUninstrumentedAndOverheadMs =

            cpuSummary?.averageUnattributedTimeMs
                ?? 0;


        const cpuSampleAccountingValid =

            cpuProfiledFrames ===

                cpuNormalSamples +

                cpuDetailedSamples;


        const cpuFrameBudgetUsage =
            percentage(

                cpuAverageTimeMs,

                TARGET_FRAME_BUDGET_MS

            );


        const cpuFrameIntervalShare =
            percentage(

                cpuAverageTimeMs,

                averageFrameTimeMs

            );


        // =====================================
        // AIRCRAFT PROFILING SAMPLE STATISTICS
        // =====================================

        const cpuSampledAircraftPerDetailedFrame =

            cpuSummary?.stages.prediction
                .averageCallsPerFrame ?? 0;


        const cpuTotalSampledAircraft =

            cpuSummary?.stages.prediction
                .totalCalls ?? 0;


        const hasComparableCPUSamples =

            cpuNormalSamples > 0 &&

            cpuDetailedSamples > 0;


        const cpuDetailedToNormalTimeRatio =

            hasComparableCPUSamples &&
            cpuAverageTimeMs > 0

                ? cpuDetailedAverageTimeMs /
                    cpuAverageTimeMs

                : null;


        const cpuDetailedToNormalDifferenceMs =

            hasComparableCPUSamples

                ? cpuDetailedAverageTimeMs -
                    cpuAverageTimeMs

                : null;


        // =====================================
        // ADAPTIVE PREDICTION SUMMARY
        // =====================================

        const predictionSummary =
            predictionAccumulator.summarizeAndReset(
                elapsedSeconds
            );


        const predictionFrameCountersValid =
            validatePredictionFrame(
                predictionRenderStats
            );


        const predictionIntervalCountersValid =
            predictionSummary.countersValid;


        const predictionSampleAccountingValid =

            predictionSummary.frames ===

                frameCount;


        // CROSS-CHECK PREDICTION AND RENDERING

        const predictionPopulationValid =

            predictionRenderStats
                .processedAircraftCount ===

                    fetchedAircraftCount;


        // =====================================
        // THREE.JS RENDERER STATISTICS
        // =====================================

        const renderInfo =
            gl.info.render;


        const memoryInfo =
            gl.info.memory;


        const cameraDistance =
            camera.position.length();


        // =====================================
        // MAIN PERFORMANCE REPORT
        // =====================================

        console.groupCollapsed(

            `[Performance] ` +

            `${averageFPS.toFixed(1)} FPS | ` +

            `Aircraft CPU: ${

                cpuNormalSamples > 0

                    ? `${cpuAverageTimeMs.toFixed(2)} ms`

                    : "N/A"

            }`

        );


        console.table({


            // AIRCRAFT POPULATION

            aircraftCount,

            fetchedAircraftCount,

            occlusionCulledCount,

            frustumCulledCount,

            capacityCulledCount,

            renderedAircraftCount,

            totalVisibilityCulled,

            cullingEfficiency:
                formatPercentage(
                    cullingEfficiency
                ),

            renderedPercentage:
                formatPercentage(
                    renderedPercentage
                ),

            countersValid,


            // LOD STATISTICS

            lowPolyAircraftCount,

            detailedAircraftCount,

            lowPolyPercentage:
                formatPercentage(
                    lowPolyPercentage
                ),

            detailedPercentage:
                formatPercentage(
                    detailedPercentage
                ),

            lodTransitionCount,

            lodTransitionsInInterval:
                lodTransitionsRef.current,

            lodCountersValid,


            // TRIANGLE STATISTICS

            aircraftTriangleCount,

            aircraftTrianglesWithoutLOD,

            lodTrianglesSaved,

            lodTriangleReduction:
                formatPercentage(
                    lodTriangleReduction
                ),

            triangleCountersValid,


            // MATRIX BUFFER STATISTICS

            partialMatrixUploadEnabled,

            matrixAllocatedBytes,

            lowPolyMatrixUploadBytes,

            detailedMatrixUploadBytes,

            matrixUploadBytes,

            matrixFullUploadBytes,

            matrixUploadBytesSaved,

            matrixUploadReduction:
                formatPercentage(
                    matrixUploadReduction
                ),

            matrixCountersValid,


            // MATRIX INTERVAL STATISTICS

            matrixUploadedMBInInterval:
                matrixUploadedMBInInterval
                    .toFixed(2),

            matrixSavedMBInInterval:
                matrixSavedMBInInterval
                    .toFixed(2),

            estimatedMatrixUploadMBps:
                estimatedMatrixUploadMBps
                    .toFixed(2),

            estimatedFullUploadMBps:
                estimatedFullUploadMBps
                    .toFixed(2),

            estimatedMatrixSavedMBps:
                estimatedMatrixSavedMBps
                    .toFixed(2),

            intervalUploadReduction:
                formatPercentage(
                    intervalUploadReduction
                ),


            // CPU PROFILER CONFIGURATION

            cpuProfilingEnabled:
                CPU_PROFILING_ENABLED,

            cpuProfileSampleInterval:
                CPU_PROFILE_SAMPLE_INTERVAL,

            cpuAircraftSamplingStride:
                CPU_PROFILE_AIRCRAFT_STRIDE,

            cpuAircraftSamplingPercentage:
                formatPercentage(

                    100 /
                    CPU_PROFILE_AIRCRAFT_STRIDE

                ),


            // CPU PROFILER ACCOUNTING

            cpuProfiledFrames,

            cpuNormalSamples,

            cpuDetailedSamples,

            cpuSampleAccountingValid,

            cpuSampledAircraftPerDetailedFrame:
                cpuSampledAircraftPerDetailedFrame
                    .toFixed(1),

            cpuTotalSampledAircraft,


            // ORDINARY CPU FRAME STATISTICS

            cpuAverageTimeMs:
                cpuAverageTimeMs.toFixed(3),

            cpuP95TimeMs:
                cpuP95TimeMs.toFixed(3),

            cpuMinTimeMs:
                cpuMinTimeMs.toFixed(3),

            cpuMaxTimeMs:
                cpuMaxTimeMs.toFixed(3),


            // DETAILED CPU FRAME STATISTICS

            cpuDetailedAverageTimeMs:
                cpuDetailedAverageTimeMs.toFixed(3),

            cpuDetailedP95TimeMs:
                cpuDetailedP95TimeMs.toFixed(3),

            cpuDetailedMaxTimeMs:
                cpuDetailedMaxTimeMs.toFixed(3),

            cpuAverageMeasuredStageMs:
                cpuAverageMeasuredStageMs
                    .toFixed(3),

            cpuAverageUninstrumentedAndOverheadMs:
                cpuAverageUninstrumentedAndOverheadMs
                    .toFixed(3),


            // CPU PROFILING OVERHEAD

            cpuDetailedToNormalTimeRatio:

                cpuDetailedToNormalTimeRatio !== null

                    ? cpuDetailedToNormalTimeRatio
                        .toFixed(3)

                    : "N/A",


            cpuDetailedToNormalDifferenceMs:

                cpuDetailedToNormalDifferenceMs !== null

                    ? cpuDetailedToNormalDifferenceMs
                        .toFixed(3)

                    : "N/A",


            // CPU BUDGET

            targetFPS:
                TARGET_FPS,

            targetFrameBudgetMs:
                TARGET_FRAME_BUDGET_MS
                    .toFixed(3),

            cpuFrameBudgetUsage:
                formatPercentage(
                    cpuFrameBudgetUsage
                ),

            cpuFrameIntervalShare:
                formatPercentage(
                    cpuFrameIntervalShare
                ),


            // ADAPTIVE PREDICTION SUMMARY

            adaptivePredictionEnabled:

                predictionRenderStats
                    .adaptivePredictionEnabled,

            simulationTier:

                predictionRenderStats
                    .simulationTier ?? "disabled",

            simulationFrequencyHz:

                predictionRenderStats
                    .simulationFrequencyHz,

            predictionCacheHitPercentage:

                formatPercentage(

                    predictionSummary
                        .cacheHitPercentage

                ),

            exactPredictionReduction:

                formatPercentage(

                    predictionSummary
                        .exactPredictionReductionPercentage

                ),

            predictionFrameCountersValid,

            predictionIntervalCountersValid,

            predictionSampleAccountingValid,

            predictionPopulationValid,


            // CAMERA AND FRAME TIMING

            cameraDistance:
                cameraDistance.toFixed(3),

            samples:
                frameCount,

            averageFPS:
                averageFPS.toFixed(2),

            averageFrameTimeMs:
                averageFrameTimeMs.toFixed(2),

            p95FrameTimeMs:
                p95FrameTimeMs.toFixed(2),

            minFrameTimeMs:
                minFrameTimeMs.toFixed(2),

            maxFrameTimeMs:
                maxFrameTimeMs.toFixed(2),


            // THREE.JS RENDERER STATISTICS

            drawCalls:
                renderInfo.calls,

            triangles:
                renderInfo.triangles,

            points:
                renderInfo.points,

            lines:
                renderInfo.lines,

            geometries:
                memoryInfo.geometries,

            textures:
                memoryInfo.textures,

            devicePixelRatio:
                gl.getPixelRatio(),

        });


        // =====================================
        // ADAPTIVE PREDICTION DETAILED REPORT
        // =====================================

        console.groupCollapsed(

            `[Prediction] ` +

            `${predictionRenderStats.simulationFrequencyHz} Hz | ` +

            `${predictionSummary.cacheHitPercentage.toFixed(2)}% cache hits | ` +

            `${predictionSummary.exactPredictionReductionPercentage.toFixed(2)}% reduction`

        );


        console.table({


            // ACTIVE SIMULATION CONFIGURATION

            adaptivePredictionEnabled:

                predictionRenderStats
                    .adaptivePredictionEnabled,

            simulationTier:

                predictionRenderStats
                    .simulationTier ?? "disabled",

            simulationFrequencyHz:

                predictionRenderStats
                    .simulationFrequencyHz,

            simulationIntervalMs:

                predictionRenderStats
                    .simulationIntervalMs
                    .toFixed(3),


            // CURRENT FRAME WORKLOAD

            processedAircraftCount:

                predictionRenderStats
                    .processedAircraftCount,

            predictionCacheSize:

                predictionRenderStats
                    .predictionCacheSize,

            predictionRefreshCount:

                predictionRenderStats
                    .predictionRefreshCount,

            predictionReuseCount:

                predictionRenderStats
                    .predictionReuseCount,

            exactPredictionCount:

                predictionRenderStats
                    .exactPredictionCount,

            interpolationCount:

                predictionRenderStats
                    .interpolationCount,


            // CURRENT FRAME VALIDATION

            predictionFrameCountersValid,

            predictionPopulationValid,


            // REPORTING INTERVAL

            reportingIntervalSeconds:
                elapsedSeconds.toFixed(3),

            predictionSampleFrames:
                predictionSummary.frames,


            // INTERVAL TOTALS

            totalProcessedAircraft:

                predictionSummary
                    .totalProcessedAircraft,

            totalPredictionRefreshes:

                predictionSummary
                    .totalRefreshes,

            totalPredictionReuses:

                predictionSummary
                    .totalReuses,

            totalExactPredictions:

                predictionSummary
                    .totalExactPredictions,

            totalInterpolations:

                predictionSummary
                    .totalInterpolations,

            exactPredictionsAvoided:

                predictionSummary
                    .exactPredictionsAvoided,


            // AVERAGE WORKLOAD

            averageProcessedAircraftPerFrame:

                predictionSummary
                    .averageProcessedAircraftPerFrame
                    .toFixed(2),

            averageRefreshesPerFrame:

                predictionSummary
                    .averageRefreshesPerFrame
                    .toFixed(2),

            averageExactPredictionsPerFrame:

                predictionSummary
                    .averageExactPredictionsPerFrame
                    .toFixed(2),


            // PEAK WORKLOAD

            peakRefreshesPerFrame:

                predictionSummary
                    .peakRefreshesPerFrame,

            peakExactPredictionsPerFrame:

                predictionSummary
                    .peakExactPredictionsPerFrame,


            // CACHE EFFICIENCY

            cacheHitPercentage:

                formatPercentage(

                    predictionSummary
                        .cacheHitPercentage

                ),

            exactPredictionReduction:

                formatPercentage(

                    predictionSummary
                        .exactPredictionReductionPercentage

                ),


            // PREDICTION RATES

            exactPredictionsPerSecond:

                predictionSummary
                    .exactPredictionsPerSecond
                    .toFixed(2),

            baselinePredictionsPerSecond:

                predictionSummary
                    .baselinePredictionsPerSecond
                    .toFixed(2),


            // INTERVAL VALIDATION

            invalidPredictionFrames:

                predictionSummary
                    .invalidFrames,

            predictionIntervalCountersValid,

            predictionSampleAccountingValid,

        });


        // =====================================
        // PREDICTION REFRESH REASON BREAKDOWN
        // =====================================

        console.table(

            Object.entries(

                predictionSummary.refreshReasons

            ).map(([reason, count]) => ({

                reason,

                count,

                percentage:

                    formatPercentage(

                        percentage(

                            count,

                            predictionSummary.totalRefreshes

                        )

                    ),

            }))

        );


        // PREDICTION VALIDATION WARNINGS

        if (

            !predictionFrameCountersValid ||

            !predictionIntervalCountersValid ||

            !predictionSampleAccountingValid ||

            !predictionPopulationValid

        ) {

            console.warn(

                "[Prediction] Prediction statistics accounting failed.",

                {

                    predictionFrameCountersValid,

                    predictionIntervalCountersValid,

                    predictionSampleAccountingValid,

                    predictionPopulationValid,

                }

            );

        }


        console.groupEnd();


        // =====================================
        // DETAILED CPU STAGE REPORT
        // =====================================

        if (

            cpuSummary &&

            cpuDetailedSamples > 0

        ) {


            // BUILD STAGE MEASUREMENT ROWS

            const stageRows =

                CPU_PROFILE_STAGES.map(
                    (stage) => {


                        const stageSummary =
                            cpuSummary.stages[stage];


                        const sampledAverageTimeMs =
                            stageSummary
                                .averageTimePerFrameMs;


                        const estimatedFullTimeMs =
                            estimateFullStageTimeMs(

                                stage,

                                sampledAverageTimeMs,

                                CPU_PROFILE_AIRCRAFT_STRIDE

                            );


                        return {

                            stage,

                            samplingMode:

                                isFrameLevelProfileStage(
                                    stage
                                )

                                    ? "Full"

                                    : "Subset",

                            sampledAverageTimeMs,

                            estimatedFullTimeMs,

                            sampledAverageCalls:

                                stageSummary
                                    .averageCallsPerFrame,

                            sampledTimePerCallUs:

                                stageSummary.totalCalls > 0

                                    ? stageSummary
                                        .averageTimePerCallMs *
                                        1000

                                    : null,

                            totalSampledTimeMs:

                                stageSummary.totalTimeMs,

                            totalSampledCalls:

                                stageSummary.totalCalls,

                            sampledStageShare:

                                stageSummary
                                    .percentageOfStageTime,

                        };

                    }
                );


            // CALCULATE EXTRAPOLATED STAGE TOTAL

            const estimatedFullStageTimeMs =

                stageRows.reduce(

                    (total, stage) =>

                        total +
                        stage.estimatedFullTimeMs,

                    0

                );


            // SORT LARGEST ESTIMATED STAGES FIRST

            stageRows.sort(

                (a, b) =>

                    b.estimatedFullTimeMs -
                    a.estimatedFullTimeMs

            );


            console.groupCollapsed(

                `[CPU Stages] ` +

                `${cpuDetailedSamples} detailed samples | ` +

                `1 in ${CPU_PROFILE_AIRCRAFT_STRIDE} aircraft`

            );


            // DETAILED STAGE TABLE

            console.table(

                stageRows.map((stage) => ({


                    stage:
                        stage.stage,

                    samplingMode:
                        stage.samplingMode,

                    sampledAverageTimeMs:

                        stage.sampledAverageTimeMs
                            .toFixed(3),

                    estimatedFullTimeMs:

                        stage.estimatedFullTimeMs
                            .toFixed(3),

                    sampledAverageCalls:

                        stage.sampledAverageCalls
                            .toFixed(1),

                    sampledTimePerCallUs:

                        stage.sampledTimePerCallUs !== null

                            ? stage.sampledTimePerCallUs
                                .toFixed(3)

                            : "N/A",

                    totalSampledTimeMs:

                        stage.totalSampledTimeMs
                            .toFixed(3),

                    totalSampledCalls:

                        stage.totalSampledCalls,

                    sampledStageShare:

                        formatPercentage(
                            stage.sampledStageShare
                        ),

                    estimatedStageShare:

                        formatPercentage(

                            percentage(

                                stage.estimatedFullTimeMs,

                                estimatedFullStageTimeMs

                            )

                        ),

                }))

            );


            // CPU PROFILING SUMMARY

            console.table({

                detailedSamples:
                    cpuDetailedSamples,

                aircraftSamplingStride:
                    CPU_PROFILE_AIRCRAFT_STRIDE,

                configuredSamplingPercentage:

                    formatPercentage(

                        100 /
                        CPU_PROFILE_AIRCRAFT_STRIDE

                    ),

                sampledAircraftPerFrame:

                    cpuSampledAircraftPerDetailedFrame
                        .toFixed(1),

                totalSampledAircraft:
                    cpuTotalSampledAircraft,

                averageNormalCPUTimeMs:

                    cpuAverageTimeMs.toFixed(3),

                averageDetailedCPUTimeMs:

                    cpuDetailedAverageTimeMs
                        .toFixed(3),

                averageMeasuredStageTimeMs:

                    cpuAverageMeasuredStageMs
                        .toFixed(3),

                estimatedFullStageTimeMs:

                    estimatedFullStageTimeMs
                        .toFixed(3),

                averageUninstrumentedAndOverheadMs:

                    cpuAverageUninstrumentedAndOverheadMs
                        .toFixed(3),

                detailedToNormalTimeRatio:

                    cpuDetailedToNormalTimeRatio !== null

                        ? cpuDetailedToNormalTimeRatio
                            .toFixed(3)

                        : "N/A",

                detailedToNormalDifferenceMs:

                    cpuDetailedToNormalDifferenceMs !== null

                        ? cpuDetailedToNormalDifferenceMs
                            .toFixed(3)

                        : "N/A",

            });


            // EXTRAPOLATION WARNING

            console.info(

                "[CPU Profiler] Aircraft stage estimates " +

                "are extrapolated from rotating subsets. " +

                "They include instrumentation overhead " +

                "and are not exact ordinary-frame costs."

            );


            // ADAPTIVE PREDICTION STAGE WARNING

            if (
                predictionRenderStats
                    .adaptivePredictionEnabled
            ) {

                console.info(

                    "[CPU Profiler] Adaptive prediction " +

                    "includes geographic conversion during " +

                    "endpoint refreshes. The standalone " +

                    "geographicConversion stage is inactive."

                );

            }


            // SAMPLE COUNT WARNING

            if (cpuDetailedSamples < 10) {

                console.warn(

                    "[CPU Profiler] Limited detailed sample " +

                    "count. Compare multiple reporting " +

                    "intervals before drawing conclusions."

                );

            }


            console.groupEnd();

        }


        // =====================================
        // GENERAL ACCOUNTING VALIDATION
        // =====================================

        if (

            !countersValid ||

            !lodCountersValid ||

            !triangleCountersValid ||

            !matrixCountersValid ||

            !cpuSampleAccountingValid

        ) {

            console.warn(

                "[Performance] Render statistics accounting failed.",

                {

                    countersValid,

                    lodCountersValid,

                    triangleCountersValid,

                    matrixCountersValid,

                    cpuSampleAccountingValid,

                }

            );

        }


        // CHECK CPU AND FRAME SAMPLE ALIGNMENT

        if (

            CPU_PROFILING_ENABLED &&

            cpuProfiledFrames !== frameCount

        ) {

            console.warn(

                "[CPU Profiler] Profiled frame count " +

                "differs from frame timing sample count.",

                {

                    cpuProfiledFrames,

                    frameCount,

                }

            );

        }


        // CLOSE MAIN PERFORMANCE GROUP

        console.groupEnd();


        // =====================================
        // RESET REPORTING INTERVAL
        // =====================================

        frameTimesRef.current.length = 0;

        lodTransitionsRef.current = 0;

        matrixUploadedBytesRef.current = 0;

        matrixFullUploadBytesRef.current = 0;

        lastReportTimeRef.current = now;


    }, PERFORMANCE_MONITOR_PRIORITY);


    // NO VISUAL OUTPUT

    return null;

}