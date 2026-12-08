"use client";

import { useRef } from "react";

import { useFrame } from "@react-three/fiber";


// CONFIGURATION

const REPORT_INTERVAL_SECONDS = 5;


// INTERFACES

interface PerformanceMonitorProps {
    aircraftCount: number;
}


// PERFORMANCE MONITOR

export default function PerformanceMonitor({
    aircraftCount,
}: PerformanceMonitorProps) {

    const frameTimes = useRef<number[]>([]);

    const elapsedTime = useRef(0);


    // FRAME MONITORING

    useFrame(({ gl, camera }, delta) => {

        // Convert frame duration to milliseconds
        const frameTimeMs = delta * 1000;

        frameTimes.current.push(frameTimeMs);

        elapsedTime.current += delta;


        // Wait until reporting interval is reached

        if (
            elapsedTime.current <
            REPORT_INTERVAL_SECONDS
        ) {
            return;
        }


        // STATISTICAL CALCULATIONS

        const samples = frameTimes.current;

        const sampleCount = samples.length;

        const totalFrameTime = samples.reduce(
            (sum, value) => sum + value,
            0
        );

        const averageFrameTime =
            totalFrameTime / sampleCount;

        const averageFPS =
            1000 / averageFrameTime;


        // SORT FRAME SAMPLES

        const sorted = [...samples].sort(
            (a, b) => a - b
        );


        // P95 FRAME TIME

        const p95Index = Math.max(
            0,
            Math.ceil(sampleCount * 0.95) - 1
        );

        const p95FrameTime = sorted[p95Index];


        // MINIMUM AND MAXIMUM FRAME TIMES

        const minFrameTime = sorted[0];

        const maxFrameTime =
            sorted[sampleCount - 1];


        // RENDERER STATISTICS

        const render = gl.info.render;

        const memory = gl.info.memory;


        // PERFORMANCE REPORT

        console.groupCollapsed(
            `[Performance] ${averageFPS.toFixed(1)} FPS`
        );

        console.table({

            aircraftCount,

            cameraDistance:
                camera.position.length().toFixed(3),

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

            drawCalls:
                render.calls,

            triangles:
                render.triangles,

            points:
                render.points,

            lines:
                render.lines,

            geometries:
                memory.geometries,

            textures:
                memory.textures,

            devicePixelRatio:
                gl.getPixelRatio(),

        });

        console.groupEnd();


        // RESET SAMPLING WINDOW

        frameTimes.current = [];

        elapsedTime.current = 0;
    });

    return null;
}