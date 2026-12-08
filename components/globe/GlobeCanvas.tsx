"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";

import GlobeScene from "./GlobeScene";

import { RENDER_CONFIG } from "@/lib/render-config";

export default function GlobeCanvas() {
    return (
        <div style={{
            width: "100%",
            height: "100dvh",
        }}>
            <Canvas
                camera={{
                    position: [0, 0, 15],

                    fov: RENDER_CONFIG.camera.fov,

                    near: RENDER_CONFIG.camera.near,

                    far: RENDER_CONFIG.camera.far,
                }}

                dpr={[1, 2]}
            >
                <Suspense fallback={null}>
                    <GlobeScene />
                </Suspense>
            </Canvas>
        </div>
    );
}