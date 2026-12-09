import assert from "node:assert/strict";

import {
    Vector3,
} from "three";

import {
    createLowPolyAircraftGeometry,
} from "../lib/aircraft-lod-geometry";


// CONFIGURATION

const EPSILON = 0.000001;

const ORIGINAL_TRIANGLES = 618;

const MAX_LOD_TRIANGLES = 80;


// CREATE GEOMETRY

const geometry =
    createLowPolyAircraftGeometry();

const positions =
    geometry.getAttribute("position");


// TEST 1 — VALID GEOMETRY

assert.ok(geometry.isBufferGeometry);

assert.ok(positions.count > 0);

console.log("PASS: Valid buffer geometry");


// TEST 2 — TRIANGLE COUNT

const triangleCount = geometry.index

    ? geometry.index.count / 3

    : positions.count / 3;

assert.ok(Number.isInteger(triangleCount));

assert.ok(triangleCount > 0);

assert.ok(
    triangleCount <= MAX_LOD_TRIANGLES
);

assert.ok(
    triangleCount < ORIGINAL_TRIANGLES
);

console.log("PASS: Low triangle count");


// TEST 3 — FINITE VERTICES

for (let i = 0; i < positions.count; i++) {

    assert.ok(
        Number.isFinite(positions.getX(i))
    );

    assert.ok(
        Number.isFinite(positions.getY(i))
    );

    assert.ok(
        Number.isFinite(positions.getZ(i))
    );

}

console.log("PASS: All vertices are finite");


// TEST 4 — BOUNDING VOLUMES

assert.ok(geometry.boundingBox);

assert.ok(geometry.boundingSphere);

assert.ok(
    geometry.boundingSphere.radius > 0
);

console.log("PASS: Valid bounding volumes");


// TEST 5 — NORMALIZED MODEL DIMENSIONS

const bounds = geometry.boundingBox;

const size = bounds.getSize(
    new Vector3()
);

const maximumDimension = Math.max(
    size.x,
    size.y,
    size.z
);

assert.ok(
    Math.abs(maximumDimension - 1) <
    EPSILON
);

console.log("PASS: Normalized model dimensions");


// TEST 6 — CENTERED GEOMETRY

const center = bounds.getCenter(
    new Vector3()
);

assert.ok(center.length() < EPSILON);

console.log("PASS: Centered geometry");


// TEST 7 — THREE-DIMENSIONAL THICKNESS

assert.ok(size.y > 0);

assert.ok(size.y < 0.1);

assert.ok(size.z > size.y);

assert.ok(size.x > size.y);

console.log("PASS: Valid model thickness");


// TEST 8 — FORWARD AXIS
//
// The nose must be centered on X
// and located at maximum positive Z.

let noseVertexCount = 0;

for (let i = 0; i < positions.count; i++) {

    const z = positions.getZ(i);

    if (
        Math.abs(z - bounds.max.z) <
        EPSILON
    ) {

        assert.ok(
            Math.abs(positions.getX(i)) <
            EPSILON
        );

        noseVertexCount++;

    }

}

assert.ok(noseVertexCount > 0);

console.log("PASS: Positive Z forward axis");


// TEST 9 — LATERAL SYMMETRY

assert.ok(
    Math.abs(
        bounds.min.x + bounds.max.x
    ) < EPSILON
);

console.log("PASS: Symmetric lateral bounds");


// TEST 10 — NO DEGENERATE TRIANGLES

const a = new Vector3();

const b = new Vector3();

const c = new Vector3();

const edge1 = new Vector3();

const edge2 = new Vector3();

const cross = new Vector3();

for (let i = 0; i < triangleCount * 3; i += 3) {

    const ai = geometry.index
        ? geometry.index.getX(i)
        : i;

    const bi = geometry.index
        ? geometry.index.getX(i + 1)
        : i + 1;

    const ci = geometry.index
        ? geometry.index.getX(i + 2)
        : i + 2;

    a.fromBufferAttribute(positions, ai);

    b.fromBufferAttribute(positions, bi);

    c.fromBufferAttribute(positions, ci);

    edge1.subVectors(b, a);

    edge2.subVectors(c, a);

    cross.crossVectors(edge1, edge2);

    assert.ok(
        cross.lengthSq() > 1e-16,
        `Degenerate triangle at index ${i / 3}`
    );

}

console.log("PASS: No degenerate triangles");


// PERFORMANCE REPORT

const reduction = (
    1 - triangleCount / ORIGINAL_TRIANGLES
) * 100;

console.table({
    originalTriangles: ORIGINAL_TRIANGLES,
    lowPolyTriangles: triangleCount,
    triangleReduction: `${reduction.toFixed(2)}%`,
    vertexCount: positions.count,
    width: size.x.toFixed(4),
    height: size.y.toFixed(4),
    length: size.z.toFixed(4),
    boundingRadius:
        geometry.boundingSphere.radius.toFixed(4),
});


// CLEANUP

geometry.dispose();


// FINAL REPORT

console.log(
    "\nAll 10 aircraft LOD geometry tests passed."
);