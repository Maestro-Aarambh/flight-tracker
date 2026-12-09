"use client";

import {
    useEffect,
    useRef,
} from "react";

import { useThree } from "@react-three/fiber";

import { PerspectiveCamera } from "three";

import type {
    OrbitControls as OrbitControlsImpl,
} from "three-stdlib";

import {
    sampleCameraViewport,
} from "@/lib/camera-viewport";

import {
    calculateViewportQuery,
    type ViewportQuery,
} from "@/lib/viewport-query";


// CONFIGURATION

const DEBOUNCE_MS = 350;

const MIN_CENTER_CHANGE_DEGREES = 0.1;

const MIN_DIMENSION_CHANGE_RATIO = 0.05;

const DEBUG_VIEWPORT = true;


// INTERFACES

interface ViewportControllerProps {
    onViewportChange: (
        query: ViewportQuery
    ) => void;
}


// LONGITUDE DIFFERENCE

function longitudeDifference(
    first: number,
    second: number
): number {

    return Math.abs(
        ((first - second + 180) % 360 + 360)
        % 360 - 180
    );

}


// DETECT SIGNIFICANT QUERY CHANGE

function hasSignificantChange(

    previous: ViewportQuery,

    next: ViewportQuery

): boolean {

    const latitudeDifference = Math.abs(

        next.latitude -
        previous.latitude

    );


    const longitudeChange =
        longitudeDifference(

            next.longitude,

            previous.longitude

        );


    const widthChangeRatio =

        Math.abs(

            next.widthKm -
            previous.widthKm

        ) / previous.widthKm;


    const heightChangeRatio =

        Math.abs(

            next.heightKm -
            previous.heightKm

        ) / previous.heightKm;


    return (

        latitudeDifference >=
            MIN_CENTER_CHANGE_DEGREES ||

        longitudeChange >=
            MIN_CENTER_CHANGE_DEGREES ||

        widthChangeRatio >=
            MIN_DIMENSION_CHANGE_RATIO ||

        heightChangeRatio >=
            MIN_DIMENSION_CHANGE_RATIO

    );

}


// VIEWPORT CONTROLLER

export default function ViewportController({

    onViewportChange,

}: ViewportControllerProps) {


    // ACCESS THREE.JS CAMERA

    const camera = useThree(
        state => state.camera
    );


    // ACCESS DEFAULT ORBIT CONTROLS

    const controls = useThree(
        state => state.controls
    ) as OrbitControlsImpl | null;


    // VIEWPORT DIMENSIONS

    const width = useThree(
        state => state.size.width
    );

    const height = useThree(
        state => state.size.height
    );


    // PERSIST PREVIOUS QUERY

    const previousQueryRef =
        useRef<ViewportQuery | null>(null);


    // VIEWPORT UPDATE LIFECYCLE

    useEffect(() => {

        if (!(camera instanceof PerspectiveCamera)) {
            return;
        }

        if (!controls) return;


        let timer:
            ReturnType<typeof setTimeout> | null =
            null;


        // CALCULATE CURRENT VIEWPORT

        function updateViewport() {

            if (!(camera instanceof PerspectiveCamera)) {
                return;
            }


            const viewport =
                sampleCameraViewport(camera);


            if (!viewport) return;


            const cameraDistance =
                camera.position.length();


            const query =
                calculateViewportQuery(

                    viewport,

                    cameraDistance

                );


            const previous =
                previousQueryRef.current;


            // IGNORE SMALL QUERY CHANGES

            if (

                previous &&

                !hasSignificantChange(
                    previous,
                    query
                )

            ) {

                return;

            }


            // SAVE QUERY

            previousQueryRef.current = query;


            // TEMPORARY DEBUG OUTPUT

            if (DEBUG_VIEWPORT) {

                console.groupCollapsed(
                    "[Viewport] Geographic query updated"
                );

                console.table({

                    longitude:
                        query.longitude,

                    latitude:
                        query.latitude,

                    widthKm:
                        query.widthKm,

                    heightKm:
                        query.heightKm,

                    cameraDistance:
                        cameraDistance.toFixed(3),

                    totalRays:
                        viewport.totalRays,

                    successfulRays:
                        viewport.successfulRays,

                });

                console.groupEnd();

            }


            // NOTIFY PARENT COMPONENT

            onViewportChange(query);

        }


        // DEBOUNCED VIEWPORT UPDATE

        function scheduleViewportUpdate() {

            if (timer !== null) {

                clearTimeout(timer);

            }


            timer = setTimeout(() => {

                timer = null;

                updateViewport();

            }, DEBOUNCE_MS);

        }


        // LISTEN FOR CAMERA CHANGES

        controls.addEventListener(

            "change",

            scheduleViewportUpdate

        );


        // INITIAL VIEWPORT CALCULATION

        scheduleViewportUpdate();


        // CLEANUP

        return () => {

            controls.removeEventListener(

                "change",

                scheduleViewportUpdate

            );


            if (timer !== null) {

                clearTimeout(timer);

            }

        };


    }, [

        camera,

        controls,

        width,

        height,

        onViewportChange,

    ]);


    return null;

}