"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";

import type ThreeGlobe from "three-globe";

import {
    Group,
    MeshBasicMaterial,
    Matrix4,
} from "three";

import { EARTH_RADIUS } from "@/lib/geo";


// CONFIGURATION

const CARTO_API_KEY =
    process.env.NEXT_PUBLIC_CARTO_API_KEY;

const MAX_TILE_LEVEL = 14;

const EARTH_TEXTURE = "/textures/earth.png";


// EARTH COMPONENT

export default function Earth() {

    const groupRef = useRef<Group>(null);

    const globeRef = useRef<ThreeGlobe | null>(null);

    const previousCameraMatrix = useRef(
        new Matrix4()
    );

    const previousProjectionMatrix = useRef(
        new Matrix4()
    );

    const needsUpdate = useRef(true);


    // INITIALIZE GLOBE

    useEffect(() => {

        const group = groupRef.current;

        if (!group) return;

        let disposed = false;

        let globe: ThreeGlobe | undefined;

        let material: MeshBasicMaterial | undefined;

        async function initializeGlobe() {

            try {

                const { default: ThreeGlobe } =
                    await import("three-globe");

                if (disposed) return;


                // CREATE GLOBE

                globe = new ThreeGlobe({
                    animateIn: false,
                });


                // LIGHTING-INDEPENDENT MATERIAL

                material = new MeshBasicMaterial({
                    color: "#ffffff",
                    toneMapped: false,
                });


                // BASE EARTH CONFIGURATION

                globe
                    .globeMaterial(material)
                    .globeImageUrl(EARTH_TEXTURE)
                    .globeCurvatureResolution(1)
                    .showAtmosphere(false);


                // CARTO DYNAMIC MAP TILES

                if (CARTO_API_KEY) {

                    globe
                        .globeTileEngineUrl(
                            (x, y, level) =>

                                `https://basemaps.cartocdn.com/rastertiles/voyager/${level}/${x}/${y}.png` +

                                `?key=${encodeURIComponent(CARTO_API_KEY)}`
                        )
                        .globeTileEngineMaxLevel(
                            MAX_TILE_LEVEL
                        );

                } else {

                    console.warn(
                        "CARTO API key missing. Using Earth texture."
                    );

                }


                // MATCH EXISTING WORLD SCALE

                globe.scale.setScalar(
                    EARTH_RADIUS /
                    globe.getGlobeRadius()
                );


                // ADD GLOBE TO SCENE

                group?.add(globe);

                globe.updateMatrixWorld(true);

                globeRef.current = globe;

                needsUpdate.current = true;

            } catch (error) {

                if (!disposed) {

                    console.error(
                        "Earth initialization failed:",
                        error
                    );

                }
            }
        }

        void initializeGlobe();


        // CLEANUP

        return () => {

            disposed = true;

            globeRef.current = null;

            if (globe) {

                globe.pauseAnimation();

                if (CARTO_API_KEY) {

                    globe.globeTileEngineClearCache();

                }

                group.remove(globe);
            }

            material?.dispose();

        };

    }, []);


    // CAMERA-AWARE TILE LOADING

    useFrame(({ camera }) => {

        const globe = globeRef.current;

        if (!globe || !CARTO_API_KEY) {
            return;
        }


        // ENSURE CAMERA MATRICES ARE CURRENT

        camera.updateMatrixWorld(true);


        // DETECT CAMERA MOVEMENT

        const cameraChanged =
            !previousCameraMatrix.current.equals(
                camera.matrixWorld
            );


        // DETECT PROJECTION CHANGES

        const projectionChanged =
            !previousProjectionMatrix.current.equals(
                camera.projectionMatrix
            );


        // SKIP UNNECESSARY TILE ENGINE UPDATES

        if (
            !needsUpdate.current &&
            !cameraChanged &&
            !projectionChanged
        ) {
            return;
        }


        // SYNCHRONIZE TILE ENGINE WITH CAMERA

        globe.setPointOfView(camera);


        // STORE CURRENT CAMERA STATE

        previousCameraMatrix.current.copy(
            camera.matrixWorld
        );

        previousProjectionMatrix.current.copy(
            camera.projectionMatrix
        );

        needsUpdate.current = false;

    }, -0.2);


    return <group ref={groupRef} />;

}