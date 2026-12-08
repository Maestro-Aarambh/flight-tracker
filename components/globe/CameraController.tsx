"use client";

import { useRef } from "react";

import { useFrame } from "@react-three/fiber";

import { OrbitControls } from "@react-three/drei";

import { MathUtils } from "three";

import type {
    OrbitControls as OrbitControlsImpl,
} from "three-stdlib";

import { RENDER_CONFIG } from "@/lib/render-config";

const CONFIG = RENDER_CONFIG.camera;

export default function CameraController() {

    const controlsRef =
        useRef<OrbitControlsImpl>(null);

    useFrame(({ camera }) => {

        const controls = controlsRef.current;

        if (!controls) return;

        // Distance from camera to orbit target
        const distance = camera.position.distanceTo(
            controls.target
        );

        // Normalize camera distance between 0 and 1
        const distanceRatio = MathUtils.clamp(
            (
                distance - CONFIG.minDistance
            ) /
            (
                CONFIG.maxDistance -
                CONFIG.minDistance
            ),
            0,
            1
        );

        // Nonlinear rotation sensitivity
        const rotationSpeed = MathUtils.lerp(
            CONFIG.minRotateSpeed,
            CONFIG.maxRotateSpeed,
            Math.pow(
                distanceRatio,
                CONFIG.rotationExponent
            )
        );

        // Update camera controls directly
        controls.rotateSpeed = rotationSpeed;
    });

    return (
        <OrbitControls
            ref={controlsRef}

            enablePan={false}
            enableZoom={true}
            enableRotate={true}
            enableDamping={true}

            dampingFactor={CONFIG.dampingFactor}

            rotateSpeed={CONFIG.minRotateSpeed}
            zoomSpeed={CONFIG.zoomSpeed}

            minDistance={CONFIG.minDistance}
            maxDistance={CONFIG.maxDistance}

            makeDefault
        />
    );
}