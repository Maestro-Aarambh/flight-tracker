import type {
    InstancedMesh,
} from "three";


// CONFIGURATION

export const MATRIX_COMPONENT_COUNT = 16;

export const MATRIX_COMPONENT_BYTES =
    Float32Array.BYTES_PER_ELEMENT;

export const INSTANCE_MATRIX_BYTES =
    MATRIX_COMPONENT_COUNT *
    MATRIX_COMPONENT_BYTES;


// VALIDATE ACTIVE INSTANCE COUNT

export function validateInstanceCount(
    activeCount: number,
    capacity: number
): void {

    if (
        !Number.isInteger(capacity) ||
        capacity < 0
    ) {
        throw new RangeError(
            `Invalid instance capacity: ${capacity}`
        );
    }

    if (
        !Number.isInteger(activeCount) ||
        activeCount < 0 ||
        activeCount > capacity
    ) {
        throw new RangeError(
            `Invalid active instance count: ${activeCount}. ` +
            `Capacity: ${capacity}`
        );
    }
}


// CALCULATE MATRIX BUFFER PAYLOAD

export function calculateInstanceUploadBytes(
    instanceCount: number
): number {

    if (
        !Number.isSafeInteger(instanceCount) ||
        instanceCount < 0 ||
        instanceCount >
            Math.floor(
                Number.MAX_SAFE_INTEGER /
                INSTANCE_MATRIX_BYTES
            )
    ) {
        throw new RangeError(
            `Invalid instance count: ${instanceCount}`
        );
    }

    return instanceCount *
        INSTANCE_MATRIX_BYTES;
}


// UPDATE ACTIVE INSTANCE BUFFER

export function updateInstanceBuffer(
    mesh: InstancedMesh,
    activeCount: number,
    partialUpload = true
): number {

    const attribute = mesh.instanceMatrix;

    const capacity = attribute.count;


    // VALIDATE BEFORE MODIFYING THE MESH

    validateInstanceCount(
        activeCount,
        capacity
    );


    // UPDATE ACTIVE INSTANCE COUNT

    mesh.count = activeCount;


    // HIDE EMPTY MESHES

    mesh.visible = activeCount > 0;


    // REMOVE PREVIOUS UPDATE RANGES

    attribute.clearUpdateRanges();


    // SKIP EMPTY BUFFER UPLOADS

    if (activeCount === 0) {
        return 0;
    }


    // PARTIAL BUFFER UPDATE

    if (partialUpload) {

        attribute.addUpdateRange(
            0,
            activeCount *
            MATRIX_COMPONENT_COUNT
        );

    }


    // SCHEDULE BUFFER UPLOAD

    attribute.needsUpdate = true;


    // RETURN ESTIMATED UPLOAD PAYLOAD

    return calculateInstanceUploadBytes(
        partialUpload
            ? activeCount
            : capacity
    );
}