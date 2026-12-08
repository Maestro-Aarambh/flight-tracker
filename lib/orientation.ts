import {
    Matrix4,
    Quaternion,
    Vector3,
} from "three";

import { degreesToRadians } from "./geo";

export function getAircraftQuaternion(
    latitude: number,
    longitude: number,
    trueTrackDegrees: number
): Quaternion {

    const lat = degreesToRadians(latitude);
    const lon = degreesToRadians(longitude);
    const track = degreesToRadians(trueTrackDegrees);

    // Local upward direction
    const up = new Vector3(
        Math.cos(lat) * Math.sin(lon),
        Math.sin(lat),
        Math.cos(lat) * Math.cos(lon)
    );

    // Local east direction
    const east = new Vector3(
        Math.cos(lon),
        0,
        -Math.sin(lon)
    );

    // Local north direction
    const north = new Vector3(
        -Math.sin(lat) * Math.sin(lon),
        Math.cos(lat),
        -Math.sin(lat) * Math.cos(lon)
    );

    // Direction of aircraft movement
    const forward = north
        .clone()
        .multiplyScalar(Math.cos(track))
        .addScaledVector(east, Math.sin(track))
        .normalize();

    // Local positive X axis
    const right = new Vector3()
        .crossVectors(up, forward)
        .normalize();

    // Construct rotation matrix
    const rotationMatrix = new Matrix4().makeBasis(
        right,
        up,
        forward
    );

    // Convert rotation matrix into quaternion
    return new Quaternion()
        .setFromRotationMatrix(rotationMatrix);
}