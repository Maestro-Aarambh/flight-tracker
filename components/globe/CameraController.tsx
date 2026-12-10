"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";

import {
    MathUtils,
    PerspectiveCamera,
} from "three";

import type {
    OrbitControls as OrbitControlsImpl,
} from "three-stdlib";

import { RENDER_CONFIG } from "@/lib/render-config";
import { EARTH_RADIUS } from "@/lib/geo";

const CONFIG = RENDER_CONFIG.camera;

export default function CameraController() {

    const controlsRef =
        useRef<OrbitControlsImpl>(null);

    useFrame(({ camera }) => {

        const controls = controlsRef.current;

        if (
            !controls ||
            !(camera instanceof PerspectiveCamera)
        ) {
            return;
        }

        // CAMERA DISTANCE

        const distance = camera.position.distanceTo(
            controls.target
        );

        // ALTITUDE ABOVE EARTH

        const altitude = Math.max(
            distance - EARTH_RADIUS,
            CONFIG.minDistance - EARTH_RADIUS
        );

        const minAltitude =
            CONFIG.minDistance - EARTH_RADIUS;

        const maxAltitude =
            CONFIG.maxDistance - EARTH_RADIUS;

        // LOGARITHMIC ZOOM NORMALIZATION

        const altitudeRatio = MathUtils.clamp(
            Math.log(altitude / minAltitude) /
            Math.log(maxAltitude / minAltitude),
            0,
            1
        );

        // ALTITUDE-DEPENDENT ROTATION SPEED

        const rotationSpeed = MathUtils.lerp(
            CONFIG.minRotateSpeed,
            CONFIG.maxRotateSpeed,
            Math.pow(
                altitudeRatio,
                CONFIG.rotationExponent
            )
        );

        // Keep angular movement proportional
        // to the camera's altitude.

        const altitudeLimitedSpeed =
            CONFIG.maxRotateSpeed *
            (altitude / maxAltitude);

        controls.rotateSpeed = MathUtils.clamp(
            Math.min(
                rotationSpeed,
                altitudeLimitedSpeed
            ),
            CONFIG.minRotateSpeed,
            CONFIG.maxRotateSpeed
        );

        // DYNAMIC NEAR CLIPPING PLANE

        const near = MathUtils.clamp(
            altitude * CONFIG.nearAltitudeFactor,
            CONFIG.minNear,
            CONFIG.maxNear
        );

        // DYNAMIC FAR CLIPPING PLANE

        const far =
            distance +
            EARTH_RADIUS +
            CONFIG.farPadding;

        // UPDATE PROJECTION ONLY WHEN NECESSARY

        const nearChanged =
            Math.abs(camera.near - near) >
            camera.near * 0.001;

        const farChanged =
            Math.abs(camera.far - far) >
            camera.far * 0.001;

        if (nearChanged || farChanged) {

            camera.near = near;
            camera.far = far;

            camera.updateProjectionMatrix();
        }

    }, -0.25);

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