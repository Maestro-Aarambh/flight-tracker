import {
    PerspectiveCamera,
    Raycaster,
    Vector2,
} from "three";

import {
    cartesianToLatLon,
    type GeographicPosition,
} from "./geo";

import {
    intersectRayWithEarth,
} from "./viewport";


// CONFIGURATION

const SAMPLE_GRID_SIZE = 9;


// INTERFACES

export interface ViewportSample {

    ndcX: number;

    ndcY: number;

    geographic: GeographicPosition;

}

export interface CameraViewport {

    center: GeographicPosition;

    samples: ViewportSample[];

    totalRays: number;

    successfulRays: number;

}


// SAMPLE CAMERA VIEWPORT

export function sampleCameraViewport(

    camera: PerspectiveCamera

): CameraViewport | null {


    // UPDATE CAMERA TRANSFORMATION

    camera.updateMatrixWorld(true);


    // REUSABLE RAYCASTING OBJECTS

    const raycaster = new Raycaster();

    const ndc = new Vector2();


    // CALCULATE VIEWPORT CENTER

    ndc.set(0, 0);

    raycaster.setFromCamera(ndc, camera);


    const centerIntersection =
        intersectRayWithEarth(

            raycaster.ray.origin,

            raycaster.ray.direction

        );


    // CAMERA IS NOT LOOKING AT EARTH

    if (!centerIntersection) {

        return null;

    }


    const center = cartesianToLatLon(

        centerIntersection.point.x,

        centerIntersection.point.y,

        centerIntersection.point.z

    );


    // STORE SUCCESSFUL INTERSECTIONS

    const samples: ViewportSample[] = [];


    // SAMPLE THE VIEWPORT GRID

    for (
        let row = 0;
        row < SAMPLE_GRID_SIZE;
        row++
    ) {

        for (
            let column = 0;
            column < SAMPLE_GRID_SIZE;
            column++
        ) {


            // CONVERT GRID INDEX TO NDC

            const ndcX =

                -1 +

                (2 * column) /
                (SAMPLE_GRID_SIZE - 1);


            const ndcY =

                1 -

                (2 * row) /
                (SAMPLE_GRID_SIZE - 1);


            ndc.set(ndcX, ndcY);


            // GENERATE CAMERA RAY

            raycaster.setFromCamera(

                ndc,

                camera

            );


            // INTERSECT EARTH

            const intersection =
                intersectRayWithEarth(

                    raycaster.ray.origin,

                    raycaster.ray.direction

                );


            // IGNORE RAYS THAT MISS EARTH

            if (!intersection) {

                continue;

            }


            // CONVERT SURFACE POINT TO GEOGRAPHIC POSITION

            const geographic = cartesianToLatLon(

                intersection.point.x,

                intersection.point.y,

                intersection.point.z

            );


            samples.push({

                ndcX,

                ndcY,

                geographic,

            });

        }

    }


    // RETURN VIEWPORT DATA

    return {

        center,

        samples,

        totalRays:
            SAMPLE_GRID_SIZE *
            SAMPLE_GRID_SIZE,

        successfulRays:
            samples.length,

    };

}