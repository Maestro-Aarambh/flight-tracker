import { EARTH_RADIUS } from "./geo";


// CONFIGURATION

// Slightly smaller occluder to provide
// tolerance near the globe's silhouette.

const OCCLUDER_RADIUS = EARTH_RADIUS - 0.02;


// INTERFACES

export interface Position3D {
    x: number;
    y: number;
    z: number;
}

export interface EarthOcclusionContext {
    cameraX: number;
    cameraY: number;
    cameraZ: number;

    directionX: number;
    directionY: number;
    directionZ: number;

    angularRadius: number;
    tangentDistance: number;
}


// PREPARE CAMERA OCCLUSION CONTEXT

export function createEarthOcclusionContext(
    camera: Position3D
): EarthOcclusionContext | null {

    const distance = Math.hypot(
        camera.x,
        camera.y,
        camera.z
    );

    if (
        !Number.isFinite(distance) ||
        distance <= OCCLUDER_RADIUS
    ) {
        return null;
    }

    return {

        cameraX: camera.x,
        cameraY: camera.y,
        cameraZ: camera.z,

        directionX: -camera.x / distance,
        directionY: -camera.y / distance,
        directionZ: -camera.z / distance,

        angularRadius: Math.asin(
            OCCLUDER_RADIUS / distance
        ),

        tangentDistance: Math.sqrt(
            distance * distance -
            OCCLUDER_RADIUS * OCCLUDER_RADIUS
        ),

    };

}


// CHECK WHETHER AIRCRAFT IS FULLY OCCLUDED

export function isAircraftOccluded(

    context: EarthOcclusionContext,

    position: Position3D,

    boundingRadius: number

): boolean {

    // DIRECTION FROM CAMERA TO AIRCRAFT

    const dx =
        position.x - context.cameraX;

    const dy =
        position.y - context.cameraY;

    const dz =
        position.z - context.cameraZ;


    const distance = Math.hypot(
        dx,
        dy,
        dz
    );


    if (
        !Number.isFinite(distance) ||
        !Number.isFinite(boundingRadius) ||
        boundingRadius < 0 ||
        distance <= boundingRadius
    ) {
        return false;
    }


    // CONSERVATIVE DEPTH CHECK
    //
    // Do not cull aircraft that may lie in
    // front of Earth's visible surface.

    if (
        distance - boundingRadius <=
        context.tangentDistance
    ) {
        return false;
    }


    // ANGLE BETWEEN EARTH AND AIRCRAFT

    const cosine = (

        dx * context.directionX +

        dy * context.directionY +

        dz * context.directionZ

    ) / distance;


    const angle = Math.acos(

        Math.max(
            -1,
            Math.min(1, cosine)
        )

    );


    // AIRCRAFT ANGULAR BOUNDING RADIUS

    const aircraftAngularRadius =
        Math.asin(
            boundingRadius / distance
        );


    // ENTIRE AIRCRAFT MUST BE HIDDEN

    return (

        angle + aircraftAngularRadius <

        context.angularRadius

    );

}