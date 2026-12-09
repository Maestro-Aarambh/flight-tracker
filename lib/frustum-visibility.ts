import {
    Frustum,
    Matrix4,
    PerspectiveCamera,
    Sphere,
    Vector3,
} from "three";


// FRUSTUM VISIBILITY CONTEXT

export interface FrustumVisibilityContext {

    frustum: Frustum;

    viewProjectionMatrix: Matrix4;

    boundingSphere: Sphere;

}


// CREATE REUSABLE CONTEXT

export function createFrustumVisibilityContext():
    FrustumVisibilityContext {

    return {

        frustum: new Frustum(),

        viewProjectionMatrix: new Matrix4(),

        boundingSphere: new Sphere(),

    };

}


// UPDATE CAMERA FRUSTUM

export function updateCameraFrustum(

    context: FrustumVisibilityContext,

    camera: PerspectiveCamera

): void {

    camera.updateMatrixWorld(true);


    // COMBINE PROJECTION AND VIEW MATRICES

    context.viewProjectionMatrix.multiplyMatrices(

        camera.projectionMatrix,

        camera.matrixWorldInverse

    );


    // EXTRACT SIX FRUSTUM PLANES

    context.frustum.setFromProjectionMatrix(

        context.viewProjectionMatrix

    );

}


// CHECK AIRCRAFT VISIBILITY

export function isAircraftInsideFrustum(

    context: FrustumVisibilityContext,

    position: Vector3,

    boundingRadius: number

): boolean {


    // CONSERVATIVE INVALID INPUT HANDLING

    if (

        !Number.isFinite(position.x) ||

        !Number.isFinite(position.y) ||

        !Number.isFinite(position.z) ||

        !Number.isFinite(boundingRadius) ||

        boundingRadius < 0

    ) {

        return true;

    }


    // REUSE EXISTING SPHERE

    context.boundingSphere.center.copy(
        position
    );

    context.boundingSphere.radius =
        boundingRadius;


    // TEST SPHERE AGAINST CAMERA FRUSTUM

    return context.frustum.intersectsSphere(

        context.boundingSphere

    );

}