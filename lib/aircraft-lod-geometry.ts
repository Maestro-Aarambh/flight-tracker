import {
    BufferGeometry,
    ExtrudeGeometry,
    Shape,
} from "three";


// LOW-POLY AIRCRAFT GEOMETRY

export function createLowPolyAircraftGeometry():
    BufferGeometry {

    const shape = new Shape();


    // NOSE

    shape.moveTo(0, 0.5);

    shape.lineTo(0.055, 0.37);

    shape.lineTo(0.055, 0.13);


    // RIGHT MAIN WING

    shape.lineTo(0.48, -0.12);

    shape.lineTo(0.48, -0.19);

    shape.lineTo(0.055, -0.055);


    // RIGHT REAR FUSELAGE

    shape.lineTo(0.04, -0.32);


    // RIGHT TAIL WING

    shape.lineTo(0.19, -0.43);

    shape.lineTo(0.19, -0.5);


    // TAIL

    shape.lineTo(0, -0.45);


    // LEFT TAIL WING

    shape.lineTo(-0.19, -0.5);

    shape.lineTo(-0.19, -0.43);


    // LEFT REAR FUSELAGE

    shape.lineTo(-0.04, -0.32);


    // LEFT MAIN WING

    shape.lineTo(-0.055, -0.055);

    shape.lineTo(-0.48, -0.19);

    shape.lineTo(-0.48, -0.12);


    // LEFT FRONT FUSELAGE

    shape.lineTo(-0.055, 0.13);

    shape.lineTo(-0.055, 0.37);


    // CLOSE AIRCRAFT SILHOUETTE

    shape.closePath();


    // GENERATE THIN THREE-DIMENSIONAL GEOMETRY

    const geometry = new ExtrudeGeometry(
        shape,
        {
            depth: 0.035,
            steps: 1,
            bevelEnabled: false,
            curveSegments: 1,
        }
    );


    // ALIGN WITH OUR EXISTING AIRCRAFT MODEL
    //
    // Forward: +Z
    // Up:      +Y

    geometry.rotateX(Math.PI / 2);


    // CENTER GEOMETRY AT LOCAL ORIGIN

    geometry.center();


    // REMOVE UNUSED MATERIAL GROUPS

    geometry.clearGroups();


    // CALCULATE BOUNDING VOLUMES

    geometry.computeBoundingBox();

    geometry.computeBoundingSphere();


    return geometry;
}