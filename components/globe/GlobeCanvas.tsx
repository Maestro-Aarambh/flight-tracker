"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";

import GlobeScene from "./GlobeScene";

export default function GlobeCanvas() {
  return (
    <div style={{ width: "100%", height: "100dvh" }}>
      <Canvas
        camera={{
          position: [0, 0, 15],
          fov: 45,
          near: 0.1,
          far: 1000,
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