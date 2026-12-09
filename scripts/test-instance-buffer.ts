import assert from "node:assert/strict";

import {
    BoxGeometry,
    MeshBasicMaterial,
    InstancedMesh,
    Matrix4,
} from "three";

import {
    MATRIX_COMPONENT_COUNT,
    INSTANCE_MATRIX_BYTES,
    calculateInstanceUploadBytes,
    validateInstanceCount,
    updateInstanceBuffer,
} from "../lib/instance-buffer";


// TEST CONFIGURATION

const CAPACITY = 10_000;


// CREATE TEST MESH

const geometry = new BoxGeometry(
    1,
    1,
    1
);

const material =
    new MeshBasicMaterial();

const mesh = new InstancedMesh(
    geometry,
    material,
    CAPACITY
);

const attribute = mesh.instanceMatrix;


// TEST 1 — MATRIX SIZE

assert.equal(
    MATRIX_COMPONENT_COUNT,
    16
);

assert.equal(
    INSTANCE_MATRIX_BYTES,
    64
);

console.log(
    "PASS: Instance matrix size"
);


// TEST 2 — ALLOCATED BUFFER CAPACITY

assert.equal(
    attribute.count,
    CAPACITY
);

assert.equal(
    attribute.array.byteLength,
    640_000
);

console.log(
    "PASS: Allocated buffer capacity"
);


// TEST 3 — VALID INSTANCE COUNTS

assert.doesNotThrow(() => {
    validateInstanceCount(0, CAPACITY);
});

assert.doesNotThrow(() => {
    validateInstanceCount(380, CAPACITY);
});

assert.doesNotThrow(() => {
    validateInstanceCount(
        CAPACITY,
        CAPACITY
    );
});

console.log(
    "PASS: Valid instance counts"
);


// TEST 4 — INVALID INSTANCE COUNTS

for (const count of [
    -1,
    10_001,
    1.5,
    NaN,
    Infinity,
]) {

    assert.throws(
        () => validateInstanceCount(
            count,
            CAPACITY
        ),
        RangeError
    );
}

console.log(
    "PASS: Invalid instance counts rejected"
);


// TEST 5 — INVALID CAPACITY

for (const capacity of [
    -1,
    1.5,
    NaN,
    Infinity,
]) {

    assert.throws(
        () => validateInstanceCount(
            0,
            capacity
        ),
        RangeError
    );
}

console.log(
    "PASS: Invalid capacity rejected"
);


// TEST 6 — UPLOAD PAYLOAD CALCULATION

assert.equal(
    calculateInstanceUploadBytes(0),
    0
);

assert.equal(
    calculateInstanceUploadBytes(1),
    64
);

assert.equal(
    calculateInstanceUploadBytes(380),
    24_320
);

assert.equal(
    calculateInstanceUploadBytes(CAPACITY),
    640_000
);

assert.throws(
    () => calculateInstanceUploadBytes(-1),
    RangeError
);

console.log(
    "PASS: Upload payload calculation"
);


// TEST 7 — PARTIAL BUFFER UPDATE

const versionBeforePartial =
    attribute.version;

const partialBytes =
    updateInstanceBuffer(
        mesh,
        380
    );

assert.equal(mesh.count, 380);

assert.equal(mesh.visible, true);

assert.equal(
    partialBytes,
    24_320
);

assert.equal(
    attribute.updateRanges.length,
    1
);

assert.equal(
    attribute.updateRanges[0].start,
    0
);

assert.equal(
    attribute.updateRanges[0].count,
    380 * 16
);

assert.equal(
    attribute.version,
    versionBeforePartial + 1
);

console.log(
    "PASS: Partial buffer update"
);


// TEST 8 — FULL CAPACITY UPDATE

const fullCapacityBytes =
    updateInstanceBuffer(
        mesh,
        CAPACITY
    );

assert.equal(
    mesh.count,
    CAPACITY
);

assert.equal(
    fullCapacityBytes,
    640_000
);

assert.equal(
    attribute.updateRanges.length,
    1
);

assert.equal(
    attribute.updateRanges[0].count,
    CAPACITY * 16
);

console.log(
    "PASS: Full capacity update"
);


// TEST 9 — REPLACE PREVIOUS UPDATE RANGE

updateInstanceBuffer(
    mesh,
    1000
);

updateInstanceBuffer(
    mesh,
    250
);

assert.equal(
    attribute.updateRanges.length,
    1
);

assert.equal(
    attribute.updateRanges[0].start,
    0
);

assert.equal(
    attribute.updateRanges[0].count,
    250 * 16
);

console.log(
    "PASS: Previous update range replaced"
);


// TEST 10 — EMPTY MESH

const versionBeforeEmpty =
    attribute.version;

const emptyBytes =
    updateInstanceBuffer(
        mesh,
        0
    );

assert.equal(mesh.count, 0);

assert.equal(mesh.visible, false);

assert.equal(emptyBytes, 0);

assert.equal(
    attribute.updateRanges.length,
    0
);

assert.equal(
    attribute.version,
    versionBeforeEmpty
);

console.log(
    "PASS: Empty mesh skips upload"
);


// TEST 11 — REACTIVATE EMPTY MESH

const reactivatedBytes =
    updateInstanceBuffer(
        mesh,
        50
    );

assert.equal(mesh.visible, true);

assert.equal(mesh.count, 50);

assert.equal(
    reactivatedBytes,
    3200
);

assert.equal(
    attribute.updateRanges[0].count,
    50 * 16
);

console.log(
    "PASS: Empty mesh reactivated"
);


// TEST 12 — FULL BUFFER BENCHMARK MODE

const fullUploadBytes =
    updateInstanceBuffer(
        mesh,
        380,
        false
    );

assert.equal(
    mesh.count,
    380
);

assert.equal(
    attribute.updateRanges.length,
    0
);

assert.equal(
    fullUploadBytes,
    640_000
);

console.log(
    "PASS: Full buffer benchmark mode"
);


// TEST 13 — INVALID UPDATE PRESERVES STATE

const previousCount =
    mesh.count;

const previousVersion =
    attribute.version;

const previousVisibility =
    mesh.visible;

assert.throws(
    () => updateInstanceBuffer(
        mesh,
        CAPACITY + 1
    ),
    RangeError
);

assert.equal(
    mesh.count,
    previousCount
);

assert.equal(
    mesh.visible,
    previousVisibility
);

assert.equal(
    attribute.version,
    previousVersion
);

console.log(
    "PASS: Invalid update preserves mesh state"
);


// TEST 14 — MATRIX DATA PRESERVED

const originalMatrix =
    new Matrix4().makeTranslation(
        10,
        20,
        30
    );

mesh.setMatrixAt(
    0,
    originalMatrix
);

updateInstanceBuffer(
    mesh,
    1
);

const retrievedMatrix =
    new Matrix4();

mesh.getMatrixAt(
    0,
    retrievedMatrix
);

assert.ok(
    originalMatrix.equals(
        retrievedMatrix
    )
);

console.log(
    "PASS: Matrix data preserved"
);


// TEST 15 — REPEATED BUFFER UPDATES

for (let i = 0; i < 10_000; i++) {

    const count =
        i % (CAPACITY + 1);

    const bytes =
        updateInstanceBuffer(
            mesh,
            count
        );

    assert.equal(
        mesh.count,
        count
    );

    assert.equal(
        bytes,
        count * 64
    );

    assert.equal(
        mesh.visible,
        count > 0
    );

    assert.equal(
        attribute.updateRanges.length,
        count > 0 ? 1 : 0
    );

    if (count > 0) {

        assert.equal(
            attribute.updateRanges[0].count,
            count * 16
        );
    }
}

console.log(
    "PASS: 10,000 repeated buffer updates"
);


// PERFORMANCE REPORT

console.table({

    capacity: CAPACITY,

    matrixComponents:
        MATRIX_COMPONENT_COUNT,

    bytesPerInstance:
        INSTANCE_MATRIX_BYTES,

    fullBufferBytes:
        calculateInstanceUploadBytes(
            CAPACITY
        ),

    activeInstances: 380,

    partialBufferBytes:
        calculateInstanceUploadBytes(
            380
        ),

    estimatedReduction:
        `${(
            (
                1 - 380 / CAPACITY
            ) * 100
        ).toFixed(2)}%`,
});


// CLEANUP

mesh.dispose();

geometry.dispose();

material.dispose();


// FINAL REPORT

console.log(
    "\nAll 15 instance buffer tests passed."
);