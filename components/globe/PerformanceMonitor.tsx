"use client";

import { useRef } from "react";

import { useFrame } from "@react-three/fiber";

import {
    aircraftRenderStats,
} from "@/lib/render-stats";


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


    // FRAME TIME SAMPLES

    const frameTimesRef = useRef<number[]>([]);


    // LAST REPORT TIMESTAMP

    const lastReportTimeRef =
        useRef<number>(0);


    // FRAME MONITORING

    useFrame(({ gl, camera }, delta) => {


        const currentTime = performance.now();


        // INITIALIZE REPORT TIMESTAMP

        if (lastReportTimeRef.current === 0) {

            lastReportTimeRef.current =
                currentTime;

            return;

        }


        // CONVERT FRAME INTERVAL TO MILLISECONDS

        const frameTimeMs = delta * 1000;


        // STORE VALID FRAME SAMPLES

        if (

            Number.isFinite(frameTimeMs) &&

            frameTimeMs > 0

        ) {

            frameTimesRef.current.push(
                frameTimeMs
            );

        }


        // CHECK REPORT INTERVAL

        const elapsedTime =

            currentTime -
            lastReportTimeRef.current;


        if (elapsedTime < REPORT_INTERVAL_MS) {

            return;

        }


        // CURRENT FRAME SAMPLES

        const frameTimes =
            frameTimesRef.current;


        if (frameTimes.length === 0) {

            lastReportTimeRef.current =
                currentTime;

            return;

        }


        // SORT FRAME INTERVALS

        const sortedFrameTimes =

            [...frameTimes].sort(
                (a, b) => a - b
            );


        // AVERAGE FRAME INTERVAL

        const totalFrameTime =
            frameTimes.reduce(

                (sum, frameTime) =>
                    sum + frameTime,

                0

            );


        const averageFrameTimeMs =

            totalFrameTime /
            frameTimes.length;


        // AVERAGE FPS

        const averageFPS =

            1000 / averageFrameTimeMs;


        // P95 FRAME INTERVAL

        const p95Index = Math.min(

            sortedFrameTimes.length - 1,

            Math.ceil(
                sortedFrameTimes.length * 0.95
            ) - 1

        );


        const p95FrameTimeMs =
            sortedFrameTimes[p95Index];


        // MINIMUM AND MAXIMUM FRAME INTERVALS

        const minFrameTimeMs =
            sortedFrameTimes[0];

        const maxFrameTimeMs =
            sortedFrameTimes[
                sortedFrameTimes.length - 1
            ];


        // CAMERA DISTANCE

        const cameraDistance =
            camera.position.length();


        // THREE.JS RENDERER STATISTICS

        const renderInfo = gl.info.render;

        const memoryInfo = gl.info.memory;


        // AIRCRAFT RENDERING STATISTICS

        const {

            fetchedAircraftCount,

            occlusionCulledCount,

            frustumCulledCount,

            renderedAircraftCount,

            capacityCulledCount,

        } = aircraftRenderStats;


        // TOTAL VISIBILITY CULLING

        const totalVisibilityCulled =

            occlusionCulledCount +

            frustumCulledCount;


        // CULLING EFFICIENCY

        const cullingEfficiency =

            fetchedAircraftCount > 0

                ? (

                    totalVisibilityCulled /

                    fetchedAircraftCount

                ) * 100

                : 0;


        // RENDERED AIRCRAFT PERCENTAGE

        const renderedPercentage =

            fetchedAircraftCount > 0

                ? (

                    renderedAircraftCount /

                    fetchedAircraftCount

                ) * 100

                : 0;


        // VERIFY AIRCRAFT COUNT INVARIANT

        const accountedAircraftCount =

            renderedAircraftCount +

            occlusionCulledCount +

            frustumCulledCount +

            capacityCulledCount;


        const countersValid =

            accountedAircraftCount ===
            fetchedAircraftCount;


        // PERFORMANCE REPORT

        console.groupCollapsed(

            `[Performance] ${
                averageFPS.toFixed(1)
            } FPS`

        );


        console.table({

            // AIRCRAFT STATISTICS

            aircraftCount,

            fetchedAircraftCount,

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


            // CAMERA STATISTICS

            cameraDistance:
                cameraDistance.toFixed(3),


            // FRAME PERFORMANCE

            samples:
                frameTimes.length,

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


            // GPU RENDERING WORKLOAD

            drawCalls:
                renderInfo.calls,

            triangles:
                renderInfo.triangles,

            points:
                renderInfo.points,

            lines:
                renderInfo.lines,


            // RENDERER RESOURCES

            geometries:
                memoryInfo.geometries,

            textures:
                memoryInfo.textures,

            devicePixelRatio:
                gl.getPixelRatio(),

        });


        // WARN ABOUT INVALID COUNTERS

        if (!countersValid) {

            console.warn(

                "[Performance] Aircraft counter mismatch",

                {

                    fetchedAircraftCount,

                    accountedAircraftCount,

                }

            );

        }


        console.groupEnd();


        // RESET SAMPLES FOR NEXT REPORT

        frameTimesRef.current.length = 0;

        lastReportTimeRef.current =
            currentTime;

    });


    return null;

}