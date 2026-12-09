import { EARTH_RADIUS } from "./geo";


// INTERFACES

export interface Vector3Coordinates {

    x: number;

    y: number;

    z: number;

}

export interface RayIntersection {

    point: Vector3Coordinates;

    distance: number;

}


// VECTOR DOT PRODUCT

function dotProduct(

    a: Vector3Coordinates,

    b: Vector3Coordinates

): number {

    return (

        a.x * b.x +

        a.y * b.y +

        a.z * b.z

    );

}


// RAY-SPHERE INTERSECTION

export function intersectRayWithEarth(

    origin: Vector3Coordinates,

    direction: Vector3Coordinates

): RayIntersection | null {


    // NORMALIZE DIRECTION VECTOR

    const directionLength = Math.hypot(

        direction.x,

        direction.y,

        direction.z

    );


    if (
        !Number.isFinite(directionLength) ||
        directionLength === 0
    ) {

        return null;

    }


    if (
        !Number.isFinite(origin.x) ||
        !Number.isFinite(origin.y) ||
        !Number.isFinite(origin.z)
    ) {

        return null;

    }


    const normalizedDirection = {

        x: direction.x / directionLength,

        y: direction.y / directionLength,

        z: direction.z / directionLength,

    };


    // QUADRATIC COEFFICIENTS

    const a = dotProduct(

        normalizedDirection,

        normalizedDirection

    );


    const b = 2 * dotProduct(

        origin,

        normalizedDirection

    );


    const c =

        dotProduct(origin, origin) -

        EARTH_RADIUS * EARTH_RADIUS;


    // DISCRIMINANT

    const discriminant =

        b * b - 4 * a * c;


    // RAY DOES NOT INTERSECT EARTH

    if (discriminant < -1e-10) {

        return null;

    }


    // CALCULATE INTERSECTION PARAMETERS

    const squareRoot = Math.sqrt(
        Math.max(0, discriminant)
    );


    const t1 =

        (-b - squareRoot) / (2 * a);


    const t2 =

        (-b + squareRoot) / (2 * a);


    // SELECT NEAREST NONNEGATIVE INTERSECTION

    let distance: number;


    if (t1 >= 0) {

        distance = t1;

    } else if (t2 >= 0) {

        distance = t2;

    } else {

        // Both intersections are behind the ray

        return null;

    }


    // CALCULATE INTERSECTION POINT

    const point = {

        x:

            origin.x +

            normalizedDirection.x * distance,

        y:

            origin.y +

            normalizedDirection.y * distance,

        z:

            origin.z +

            normalizedDirection.z * distance,

    };


    return {

        point,

        distance,

    };

}