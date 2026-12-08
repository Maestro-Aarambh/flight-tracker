"use client";

import { useEffect, useRef } from "react";
import type ThreeGlobe from "three-globe";
import { Group, MeshPhongMaterial } from "three";

import { EARTH_RADIUS } from "@/lib/geo";

export default function Earth() {
    const groupRef = useRef<Group>(null);

    useEffect(() => {
        const group = groupRef.current;

        if (!group) return;

        const controller = new AbortController();

        let globe: ThreeGlobe | undefined;

        async function initializeGlobe() {
            try {
                const { default: ThreeGlobe } = await import("three-globe");

                const response = await fetch("/geo/countries.geojson", {
                    signal: controller.signal,
                });

                if (!response.ok) {
                    throw new Error("Failed to load geographic data");
                }

                const countries = await response.json();

                if (controller.signal.aborted) return;

                globe = new ThreeGlobe({
                    animateIn: false,
                });

                globe
                    .hexPolygonsData(countries.features)
                    .hexPolygonResolution(4)
                    .hexPolygonMargin(0.65)
                    .hexPolygonUseDots(true)
                    .hexPolygonColor(() => "#8495c9")
                    .hexPolygonAltitude(0.002)
                    .showAtmosphere(true)
                    .atmosphereColor("#4565b5")
                    .atmosphereAltitude(0.12);

                const material =
                    globe.globeMaterial() as MeshPhongMaterial;

                material.color.set("#080e35");
                material.emissive.set("#080e35");
                material.emissiveIntensity = 0.25;
                material.shininess = 5;

                globe.scale.setScalar(
                    EARTH_RADIUS / globe.getGlobeRadius()
                );

                group?.add(globe);

            } catch (error) {
                if (!controller.signal.aborted) {
                    console.error("Globe initialization failed:", error);
                }
            }
        }

        void initializeGlobe();

        return () => {
            controller.abort();

            if (globe) {
                group.remove(globe);
                globe.pauseAnimation();
            }
        };
    }, []);

    return <group ref={groupRef} />;
}