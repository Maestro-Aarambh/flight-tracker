"use client";

import { Suspense } from "react";

import { Canvas } from "@react-three/fiber";

import GlobeScene from "./GlobeScene";

import CameraControlBridge from "./CameraControlBridge";

import CameraControlPanel from "./CameraControlPanel";


// GLOBE CANVAS

export default function GlobeCanvas() {

    return (

        <div
            className="
                relative
                h-[100dvh]
                w-full
                overflow-hidden
                bg-[#030407]
            "
        >

            <Canvas
                camera={{
                    position: [0, 0, 15],
                    fov: 45,
                    near: 0.01,
                    far: 1000,
                }}
                dpr={[1, 2]}
                style={{
                    width: "100%",
                    height: "100%",
                }}
            >

                <Suspense fallback={null}>

                    <GlobeScene />

                    <CameraControlBridge />

                </Suspense>

            </Canvas>


            {/* HTML CAMERA CONTROLS */}

            {process.env.NEXT_PUBLIC_ENABLE_PERF_MONITOR ===
                "true" && (

                <CameraControlPanel />

            )}

        </div>

    );

}