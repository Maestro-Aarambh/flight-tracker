import {
    Matrix4,
    Quaternion,
    Vector3,
} from "three";

import type {
    CachedCartesianPosition,
} from "./aircraft-prediction-cache";


// CONSTANTS

const DEG_TO_RAD = Math.PI / 180;

const POSITION_EPSILON = 1e-12;


// REUSABLE ORIENTATION CONTEXT

export interface CartesianOrientationContext {

    readonly up: Vector3;

    readonly east: Vector3;

    readonly north: Vector3;

    readonly forward: Vector3;

    readonly right: Vector3;

    readonly rotationMatrix: Matrix4;

}


// CREATE REUSABLE CONTEXT

export function createCartesianOrientationContext():
    CartesianOrientationContext {

    return {

        up: new Vector3(),

        east: new Vector3(),

        north: new Vector3(),

        forward: new Vector3(),

        right: new Vector3(),

        rotationMatrix: new Matrix4(),

    };

}


// CALCULATE AIRCRAFT ORIENTATION
// DIRECTLY FROM CARTESIAN POSITION

export function writeCartesianAircraftQuaternion(

    context: CartesianOrientationContext,

    position: CachedCartesianPosition,

    trueTrackDegrees: number,

    target: Quaternion

): Quaternion {

    const {

        up,

        east,

        north,

        forward,

        right,

        rotationMatrix,

    } = context;


    // VALIDATE POSITION

    const radiusSquared =

        position.x * position.x +

        position.y * position.y +

        position.z * position.z;


    if (

        !Number.isFinite(radiusSquared) ||

        radiusSquared <= POSITION_EPSILON

    ) {

        return target.identity();

    }


    // LOCAL UP VECTOR

    const inverseRadius =
        1 / Math.sqrt(radiusSquared);

    up.set(

        position.x * inverseRadius,

        position.y * inverseRadius,

        position.z * inverseRadius

    );


    // LOCAL EAST VECTOR

    const horizontalSquared =

        up.x * up.x +

        up.z * up.z;


    if (horizontalSquared > POSITION_EPSILON) {

        const inverseHorizontal =

            1 / Math.sqrt(horizontalSquared);


        east.set(

            up.z * inverseHorizontal,

            0,

            -up.x * inverseHorizontal

        );

    } else {


        // POLE FALLBACK
        //
        // Longitude becomes ambiguous
        // at the geographic poles.

        east.set(1, 0, 0);

    }


    // LOCAL NORTH VECTOR

    north.crossVectors(
        up,
        east
    ).normalize();


    // VALIDATE AIRCRAFT HEADING

    const heading =

        Number.isFinite(trueTrackDegrees)

            ? trueTrackDegrees

            : 0;


    const trackRadians =
        heading * DEG_TO_RAD;


    // AIRCRAFT FORWARD DIRECTION

    forward

        .copy(north)

        .multiplyScalar(
            Math.cos(trackRadians)
        )

        .addScaledVector(

            east,

            Math.sin(trackRadians)

        )

        .normalize();


    // AIRCRAFT RIGHT VECTOR

    right.crossVectors(

        up,

        forward

    ).normalize();


    // CREATE ORIENTATION MATRIX

    rotationMatrix.makeBasis(

        right,

        up,

        forward

    );


    // WRITE INTO EXISTING QUATERNION

    return target

        .setFromRotationMatrix(
            rotationMatrix
        )

        .normalize();

}