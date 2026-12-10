"use client";

import {
    useEffect,
    useMemo,
    useRef,
} from "react";

import {
    useFrame,
    useThree,
} from "@react-three/fiber";

import {
    MathUtils,
    PerspectiveCamera,
    Quaternion,
    Vector3,
} from "three";

import type {
    OrbitControls,
} from "three-stdlib";

import {
    consumeCameraDistanceRequest,
    publishCameraDistance,
} from "@/lib/camera-control-store";

import { RENDER_CONFIG } from "@/lib/render-config";
import { EARTH_RADIUS } from "@/lib/geo";
import type { RefObject } from "react";
import type { AircraftTrackingPosition } from "./AircraftLayer";


// ==========================================
// CONFIGURATION
// ==========================================

const CONFIG = RENDER_CONFIG.camera;

const AIRCRAFT_FOCUS_DISTANCE = 7;

const MIN_TRANSITION_DURATION = 1.5;

const MAX_TRANSITION_DURATION = 3.5;

const MAX_TRANSITION_DISTANCE = 15;

const ZOOM_OUT_END = 0.20;

const ROTATION_END = 0.62;
const FOLLOW_RESPONSE = 14;
const DRAG_THRESHOLD_PX = 4;


// ==========================================
// FOCUS REQUEST
// ==========================================

export interface CameraFocusRequest {
    id: number;
    latitude: number;
    longitude: number;
    aircraftId?: string;
    preserveDistance?: boolean;
}

interface CameraControlBridgeProps {
    focusRequest?: CameraFocusRequest | null;
    trackingPositionRef: RefObject<AircraftTrackingPosition>;
    followAircraftId: string | null;
    onStopFollowing: () => void;
}


// ==========================================
// ANIMATION STATE
// ==========================================

interface CameraAnimation {
    elapsed: number;
    duration: number;

    startDirection: Vector3;
    endDirection: Vector3;

    rotation: Quaternion;

    startDistance: number;
    transitionDistance: number;
    endDistance: number;

    originalDamping: boolean;
}


// ==========================================
// QUINTIC EASING
// ==========================================

function smootherstep(value: number): number {

    const t = MathUtils.clamp(value, 0, 1);

    return t * t * t * (
        t * (t * 6 - 15) + 10
    );

}


// ==========================================
// LOGARITHMIC DISTANCE INTERPOLATION
// ==========================================

function interpolateDistance(
    startDistance: number,
    endDistance: number,
    progress: number
): number {

    const minimumAltitude = Math.max(
        CONFIG.minDistance - EARTH_RADIUS,
        0.000001
    );

    const startAltitude = Math.max(
        startDistance - EARTH_RADIUS,
        minimumAltitude
    );

    const endAltitude = Math.max(
        endDistance - EARTH_RADIUS,
        minimumAltitude
    );

    const logarithmicAltitude = MathUtils.lerp(
        Math.log(startAltitude),
        Math.log(endAltitude),
        progress
    );

    return MathUtils.clamp(
        EARTH_RADIUS + Math.exp(logarithmicAltitude),
        CONFIG.minDistance,
        CONFIG.maxDistance
    );

}


// ==========================================
// GEOGRAPHICAL DIRECTION
// ==========================================

function writeGeographicalDirection(
    latitude: number,
    longitude: number,
    target: Vector3
): Vector3 {

    const lat = MathUtils.degToRad(latitude);

    const lon = MathUtils.degToRad(longitude);

    return target.set(
        Math.cos(lat) * Math.sin(lon),
        Math.sin(lat),
        Math.cos(lat) * Math.cos(lon)
    ).normalize();

}


// ==========================================
// CAMERA CONTROL BRIDGE
// ==========================================

export default function CameraControlBridge({
    focusRequest = null,
    trackingPositionRef,
    followAircraftId,
    onStopFollowing,
}: CameraControlBridgeProps) {

    const controls = useThree(
        (state) => state.controls
    ) as OrbitControls | null;


    const canvas = useThree((state) => state.gl.domElement);
    const blockedFollowId = useRef<string | null>(null);

    useEffect(() => {
        blockedFollowId.current = null;
    }, [followAircraftId]);

    // Track processed camera requests.

    const lastFocusRequestId =
        useRef<number | null>(null);


    // Current camera animation.

    const animationRef =
        useRef<CameraAnimation | null>(null);


    // Reusable objects.

    const direction = useMemo(
        () => new Vector3(),
        []
    );

    const targetDirection = useMemo(
        () => new Vector3(),
        []
    );

    const interpolatedRotation = useMemo(
        () => new Quaternion(),
        []
    );


    const trackingRotation = useMemo(() => new Quaternion(), []);

    // Stop following on a single-pointer drag, not wheel zoom or touch pinch.
    useEffect(() => {
        if (!followAircraftId) return;

        const pointers = new Map<number, { x: number; y: number }>();
        let pinchGesture = false;

        function onPointerDown(event: PointerEvent) {
            if (event.pointerType === "mouse" && event.button !== 0) return;
            pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (pointers.size > 1) pinchGesture = true;
        }

        function onPointerMove(event: PointerEvent) {
            const start = pointers.get(event.pointerId);
            if (!start || pinchGesture || pointers.size !== 1) return;
            if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < DRAG_THRESHOLD_PX) return;
            if (blockedFollowId.current === followAircraftId) return;
            blockedFollowId.current = followAircraftId;
            if (focusRequest) lastFocusRequestId.current = focusRequest.id;
            if (controls && animationRef.current) {
                controls.enableDamping = animationRef.current.originalDamping;
                animationRef.current = null;
            }
            onStopFollowing();
        }

        function onPointerEnd(event: PointerEvent) {
            pointers.delete(event.pointerId);
            if (pointers.size === 0) pinchGesture = false;
        }

        function resetPointers() {
            pointers.clear();
            pinchGesture = false;
        }

        canvas.addEventListener("pointerdown", onPointerDown, true);
        window.addEventListener("pointermove", onPointerMove, true);
        window.addEventListener("pointerup", onPointerEnd, true);
        window.addEventListener("pointercancel", onPointerEnd, true);
        window.addEventListener("blur", resetPointers);

        return () => {
            canvas.removeEventListener("pointerdown", onPointerDown, true);
            window.removeEventListener("pointermove", onPointerMove, true);
            window.removeEventListener("pointerup", onPointerEnd, true);
            window.removeEventListener("pointercancel", onPointerEnd, true);
            window.removeEventListener("blur", resetPointers);
        };
    }, [canvas, controls, followAircraftId, focusRequest, onStopFollowing]);

    // ======================================
    // CANCEL ON MANUAL INTERACTION
    // ======================================

    useEffect(() => {

        if (!controls) {
            return;
        }

        function cancelAnimation() {

            const animation = animationRef.current;

            if (!animation || !controls) {
                return;
            }

            controls.enableDamping =
                animation.originalDamping;

            animationRef.current = null;

        }

        controls.addEventListener(
            "start",
            cancelAnimation
        );

        return () => {

            controls.removeEventListener(
                "start",
                cancelAnimation
            );

            cancelAnimation();

        };

    }, [controls]);


    // ======================================
    // CAMERA FRAME LOOP
    // ======================================

    useFrame(({ camera }, delta) => {

        if (
            !controls ||
            !(camera instanceof PerspectiveCamera)
        ) {
            return;
        }


        // Read pending manual distance request.

        const requestedDistance =
            consumeCameraDistanceRequest();


        // ==================================
        // CANCEL CLEARED FOCUS
        // ==================================

        if (!focusRequest && animationRef.current) {

            controls.enableDamping =
                animationRef.current.originalDamping;

            animationRef.current = null;

        }


        // ==================================
        // MANUAL CAMERA DISTANCE
        // ==================================

        if (requestedDistance !== null) {

            if (animationRef.current) {

                controls.enableDamping =
                    animationRef.current.originalDamping;

                animationRef.current = null;

            }

            const originalDamping =
                controls.enableDamping;

            controls.enableDamping = false;

            // Clear existing camera inertia.

            controls.update();

            direction.subVectors(
                camera.position,
                controls.target
            );

            if (direction.lengthSq() > 0) {

                direction.setLength(
                    MathUtils.clamp(
                        requestedDistance,
                        CONFIG.minDistance,
                        CONFIG.maxDistance
                    )
                );

                camera.position
                    .copy(controls.target)
                    .add(direction);

                controls.update();

                camera.updateMatrixWorld(true);

            }

            controls.enableDamping =
                originalDamping;

            if (focusRequest) {

                lastFocusRequestId.current =
                    focusRequest.id;

            }

        }


        // ==================================
        // INITIALIZE FOCUS ANIMATION
        // ==================================

        else if (
            focusRequest &&
            focusRequest.id !==
                lastFocusRequestId.current
        ) {

            lastFocusRequestId.current =
                focusRequest.id;


            // Preserve damping state when replacing
            // an animation already in progress.

            const originalDamping =
                animationRef.current?.originalDamping ??
                controls.enableDamping;


            controls.enableDamping = false;

            controls.update();


            // Starting orbital direction.

            direction.subVectors(
                camera.position,
                controls.target
            );

            const startDistance =
                direction.length();

            direction.normalize();


            // Destination direction.

            const tracking = trackingPositionRef.current;
            if (focusRequest.aircraftId && tracking.icao24 === focusRequest.aircraftId) {
                targetDirection.copy(tracking.position).normalize();
            } else {
                writeGeographicalDirection(
                    focusRequest.latitude,
                    focusRequest.longitude,
                    targetDirection
                );
            }


            // Angular separation.

            const angle =
                direction.angleTo(targetDirection);

            const angularRatio =
                angle / Math.PI;


            // Increase duration for distant aircraft.

            const duration = MathUtils.lerp(
                MIN_TRANSITION_DURATION,
                MAX_TRANSITION_DURATION,
                Math.sqrt(angularRatio)
            );


            const endDistance = MathUtils.clamp(
                focusRequest.preserveDistance ? startDistance : AIRCRAFT_FOCUS_DISTANCE,
                CONFIG.minDistance,
                CONFIG.maxDistance
            );


            // Overview altitude during rotation.

            const overviewDistance = focusRequest.preserveDistance && angle < 0.2
                ? startDistance
                : MathUtils.lerp(
                    endDistance,
                    MAX_TRANSITION_DISTANCE,
                    Math.sqrt(angularRatio)
                );


            const transitionDistance =
                MathUtils.clamp(
                    Math.max(
                        startDistance,
                        overviewDistance,
                        endDistance
                    ),
                    CONFIG.minDistance,
                    CONFIG.maxDistance
                );


            // Shortest spherical rotation.

            const rotation =
                new Quaternion().setFromUnitVectors(
                    direction,
                    targetDirection
                );


            animationRef.current = {
                elapsed: 0,
                duration,

                startDirection: direction.clone(),

                endDirection: targetDirection.clone(),

                rotation,

                startDistance,
                transitionDistance,
                endDistance,
                originalDamping,
            };

        }


        // ==================================
        // UPDATE ACTIVE ANIMATION
        // ==================================

        const animation = animationRef.current;

        if (animation) {

            animation.elapsed += Math.min(
                delta,
                0.05
            );


            const progress = MathUtils.clamp(
                animation.elapsed / animation.duration,
                0,
                1
            );


            let distance: number;

            let rotationProgress: number;


            // ==============================
            // PHASE 1 — SMOOTH ZOOM OUT
            // ==============================

            if (progress < ZOOM_OUT_END) {

                const phase = smootherstep(
                    progress / ZOOM_OUT_END
                );

                distance = interpolateDistance(
                    animation.startDistance,
                    animation.transitionDistance,
                    phase
                );

                rotationProgress = 0;

            }


            // ==============================
            // PHASE 2 — SPHERICAL ROTATION
            // ==============================

            else if (progress < ROTATION_END) {

                const phase = smootherstep(
                    (progress - ZOOM_OUT_END) /
                    (ROTATION_END - ZOOM_OUT_END)
                );

                distance =
                    animation.transitionDistance;

                rotationProgress = phase;

            }


            // ==============================
            // PHASE 3 — SMOOTH ZOOM IN
            // ==============================

            else {

                const phase = smootherstep(
                    (progress - ROTATION_END) /
                    (1 - ROTATION_END)
                );

                distance = interpolateDistance(
                    animation.transitionDistance,
                    animation.endDistance,
                    phase
                );

                rotationProgress = 1;

            }


            // ==============================
            // INTERPOLATE CAMERA ROTATION
            // ==============================

            interpolatedRotation
                .identity()
                .slerp(
                    animation.rotation,
                    rotationProgress
                );


            direction
                .copy(animation.startDirection)
                .applyQuaternion(
                    interpolatedRotation
                )
                .normalize()
                .multiplyScalar(distance);


            // Use the exact endpoint on the final frame.

            if (progress >= 1) {

                direction
                    .copy(animation.endDirection)
                    .multiplyScalar(
                        animation.endDistance
                    );

            }


            // ==============================
            // APPLY CAMERA TRANSFORM
            // ==============================

            camera.position
                .copy(controls.target)
                .add(direction);


            controls.update();

            camera.updateMatrixWorld(true);


            // ==============================
            // COMPLETE ANIMATION
            // ==============================

            if (progress >= 1) {

                controls.enableDamping =
                    animation.originalDamping;

                animationRef.current = null;

            }

        }


        // ==================================
        // CONTINUOUS AIRCRAFT FOLLOW
        // ==================================

        // The renderer runs later in the frame, so this reads its previous
        // completed prediction before the current frame's visibility calculations.
        const tracking = trackingPositionRef.current;
        if (
            !animation &&
            followAircraftId &&
            blockedFollowId.current !== followAircraftId &&
            tracking.icao24 === followAircraftId
        ) {
            direction.subVectors(camera.position, controls.target);
            const distance = direction.length();
            if (distance > 0 && tracking.position.lengthSq() > 0) {
                direction.normalize();
                targetDirection.copy(tracking.position).normalize();
                trackingRotation.setFromUnitVectors(direction, targetDirection);
                const alpha = 1 - Math.exp(-FOLLOW_RESPONSE * Math.min(delta, 0.05));
                interpolatedRotation.identity().slerp(trackingRotation, alpha);
                direction.applyQuaternion(interpolatedRotation).normalize().multiplyScalar(distance);
                camera.position.copy(controls.target).add(direction);
                controls.update();
                camera.updateMatrixWorld(true);
            }
        }

        // ==================================
        // PUBLISH CAMERA DISTANCE
        // ==================================

        const actualDistance =
            camera.position.distanceTo(
                controls.target
            );

        if (!animationRef.current) {
            publishCameraDistance(actualDistance);
        }

    }, -0.5);


    return null;

}
