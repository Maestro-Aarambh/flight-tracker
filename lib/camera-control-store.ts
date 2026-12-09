import { RENDER_CONFIG } from "./render-config";

const CONFIG = RENDER_CONFIG.camera;

type Listener = () => void;

const listeners = new Set<Listener>();


// CURRENT MEASURED CAMERA DISTANCE

let measuredDistance = 15;


// PENDING CAMERA COMMAND

let requestedDistance: number | null = null;


// VALIDATE CAMERA DISTANCE

export function clampCameraDistance(
    distance: number
): number {

    return Math.min(
        Math.max(
            distance,
            CONFIG.minDistance
        ),
        CONFIG.maxDistance
    );
}


// SUBSCRIBE TO CAMERA CHANGES

export function subscribeCameraDistance(
    listener: Listener
): () => void {

    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}


// READ CURRENT CAMERA DISTANCE

export function getCameraDistance(): number {

    return measuredDistance;
}


// SERVER SNAPSHOT FOR NEXT.JS

export function getServerCameraDistance(): number {

    return 15;
}


// REQUEST CAMERA DISTANCE CHANGE

export function requestCameraDistance(
    distance: number
): void {

    if (!Number.isFinite(distance)) {
        return;
    }

    requestedDistance =
        clampCameraDistance(distance);
}


// CONSUME PENDING CAMERA COMMAND

export function consumeCameraDistanceRequest():
    number | null {

    const distance = requestedDistance;

    requestedDistance = null;

    return distance;
}


// PUBLISH MEASURED CAMERA DISTANCE

export function publishCameraDistance(
    distance: number
): void {

    if (!Number.isFinite(distance)) {
        return;
    }

    const roundedDistance =
        Math.round(distance * 1000) / 1000;


    // AVOID UNNECESSARY REACT UPDATES

    if (roundedDistance === measuredDistance) {
        return;
    }

    measuredDistance = roundedDistance;


    // NOTIFY SUBSCRIBERS

    for (const listener of listeners) {
        listener();
    }
}