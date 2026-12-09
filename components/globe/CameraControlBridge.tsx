"use client";

import { useMemo } from "react";

import {
    useFrame,
    useThree,
} from "@react-three/fiber";

import {
    PerspectiveCamera,
    Vector3,
} from "three";

import type {
    OrbitControls,
} from "three-stdlib";

import {
    consumeCameraDistanceRequest,
    publishCameraDistance,
} from "@/lib/camera-control-store";


// CAMERA CONTROL BRIDGE

export default function CameraControlBridge() {


    // ACCESS EXISTING ORBIT CONTROLS

    const controls = useThree(
        (state) => state.controls
    ) as OrbitControls | null;


    // REUSABLE CAMERA DIRECTION

    const direction = useMemo(
        () => new Vector3(),
        []
    );


    // CAMERA SYNCHRONIZATION LOOP

    useFrame(({ camera }) => {

        if (
            !controls ||
            !(camera instanceof PerspectiveCamera)
        ) {
            return;
        }


        // READ PENDING DISTANCE REQUEST

        const requestedDistance =
            consumeCameraDistanceRequest();


        // APPLY REQUESTED DISTANCE

        if (requestedDistance !== null) {


            // PRESERVE CURRENT CAMERA DIRECTION

            direction.subVectors(
                camera.position,
                controls.target
            );


            if (direction.lengthSq() > 0) {


                // PRESERVE ORIGINAL DAMPING SETTING

                const originalDamping =
                    controls.enableDamping;


                // CLEAR PENDING CONTROL INERTIA

                controls.enableDamping = false;

                controls.update();


                // SET EXACT ORBIT DISTANCE

                direction.setLength(
                    requestedDistance
                );

                camera.position
                    .copy(controls.target)
                    .add(direction);


                // SYNCHRONIZE ORBIT CONTROLS

                controls.update();

                controls.enableDamping =
                    originalDamping;


                // UPDATE CAMERA WORLD MATRICES

                camera.updateMatrixWorld(true);

            }
        }


        // PUBLISH ACTUAL CAMERA DISTANCE

        const actualDistance =
            camera.position.distanceTo(
                controls.target
            );

        publishCameraDistance(
            actualDistance
        );


    }, -0.5);


    return null;

}