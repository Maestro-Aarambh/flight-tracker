import {
    Matrix4,
    Quaternion,
    Vector3,
} from "three";

import {
    degreesToRadians,
} from "./geo";


// REUSABLE ORIENTATION CONTEXT

export interface AircraftOrientationContext {

    up: Vector3;

    east: Vector3;

    north: Vector3;

    forward: Vector3;

    right: Vector3;

    rotationMatrix: Matrix4;

}


// CREATE CONTEXT ONCE

export function createAircraftOrientationContext():
    AircraftOrientationContext {

    return {

        up: new Vector3(),

        east: new Vector3(),

        north: new Vector3(),

        forward: new Vector3(),

        right: new Vector3(),

        rotationMatrix: new Matrix4(),

    };

}


// ALLOCATION-FREE ORIENTATION CALCULATION

export function updateAircraftQuaternion(

    context: AircraftOrientationContext,

    latitude: number,

    longitude: number,

    trueTrackDegrees: number,

    target: Quaternion

): Quaternion {


    // CONVERT ANGLES TO RADIANS

    const lat = degreesToRadians(latitude);

    const lon = degreesToRadians(longitude);

    const track =
        degreesToRadians(trueTrackDegrees);


    // PRECOMPUTE TRIGONOMETRIC VALUES

    const sinLat = Math.sin(lat);

    const cosLat = Math.cos(lat);

    const sinLon = Math.sin(lon);

    const cosLon = Math.cos(lon);

    const sinTrack = Math.sin(track);

    const cosTrack = Math.cos(track);


    // LOCAL UP VECTOR

    context.up.set(

        cosLat * sinLon,

        sinLat,

        cosLat * cosLon

    );


    // LOCAL EAST VECTOR

    context.east.set(

        cosLon,

        0,

        -sinLon

    );


    // LOCAL NORTH VECTOR

    context.north.set(

        -sinLat * sinLon,

        cosLat,

        -sinLat * cosLon

    );


    // AIRCRAFT FORWARD DIRECTION

    context.forward

        .copy(context.north)

        .multiplyScalar(cosTrack)

        .addScaledVector(
            context.east,
            sinTrack
        )

        .normalize();


    // COMPLETE MODEL BASIS

    context.right

        .crossVectors(

            context.up,

            context.forward

        )

        .normalize();


    // BUILD ROTATION MATRIX

    context.rotationMatrix.makeBasis(

        context.right,

        context.up,

        context.forward

    );


    // WRITE DIRECTLY INTO TARGET QUATERNION

    return target.setFromRotationMatrix(

        context.rotationMatrix

    );

}


// BACKWARD-COMPATIBLE FUNCTION

export function getAircraftQuaternion(

    latitude: number,

    longitude: number,

    trueTrackDegrees: number

): Quaternion {

    return updateAircraftQuaternion(

        createAircraftOrientationContext(),

        latitude,

        longitude,

        trueTrackDegrees,

        new Quaternion()

    );

}