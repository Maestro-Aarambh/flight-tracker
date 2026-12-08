"use client";

import { useMemo } from "react";
import { useGLTF } from "@react-three/drei";

import {
    Mesh,
    Vector3,
    type BufferGeometry,
} from "three";

const MODEL_PATH = "/models/aircraft.glb";

export function useAircraftGeometry(): BufferGeometry {
    const { scene } = useGLTF(MODEL_PATH);

    return useMemo(() => {
        scene.updateMatrixWorld(true);

        // Find the aircraft mesh
        const mesh = scene.getObjectByProperty(
            "isMesh",
            true
        );

        if (!(mesh instanceof Mesh)) {
            throw new Error("Aircraft mesh not found");
        }

        // Clone the original geometry
        const geometry: BufferGeometry =
            mesh.geometry.clone();

        // Apply existing model transformations
        geometry.applyMatrix4(mesh.matrixWorld);

        // Calculate original dimensions
        geometry.computeBoundingBox();

        const size = new Vector3();

        if (!geometry.boundingBox) {
            throw new Error("Aircraft bounding box not found");
        }

        geometry.boundingBox.getSize(size);

        console.log("Original aircraft dimensions:", {
            x: size.x,
            y: size.y,
            z: size.z,
        });

        // Center the geometry
        geometry.center();

        // Calculate normalization scale
        const maxDimension = Math.max(
            size.x,
            size.y,
            size.z
        );

        if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
            throw new Error("Invalid aircraft dimensions");
        }

        const scale = 1 / maxDimension;

        // Normalize geometry
        geometry.scale(scale, scale, scale);

        // Recalculate spatial boundaries
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();

        return geometry;

    }, [scene]);
}

useGLTF.preload(MODEL_PATH);