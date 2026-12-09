import type {
    CPUProfileStage,
} from "./cpu-profiler";


// CONFIGURATION

export const DEFAULT_AIRCRAFT_SAMPLE_STRIDE = 16;


// VALIDATE SAMPLING STRIDE

export function validateSamplingStride(
    stride: number
): void {

    if (
        !Number.isSafeInteger(stride) ||
        stride <= 0
    ) {

        throw new RangeError(
            `Invalid aircraft sampling stride: ${stride}`
        );

    }

}


// FRAME-LEVEL STAGES

export function isFrameLevelProfileStage(
    stage: CPUProfileStage
): boolean {

    return (
        stage === "cameraPreparation" ||
        stage === "bufferScheduling"
    );

}


// ESTIMATE WHOLE-FRAME STAGE TIME

export function estimateFullStageTimeMs(
    stage: CPUProfileStage,
    sampledTimeMs: number,
    stride: number
): number {

    validateSamplingStride(stride);

    if (
        !Number.isFinite(sampledTimeMs) ||
        sampledTimeMs < 0
    ) {

        throw new RangeError(
            `Invalid sampled stage time: ${sampledTimeMs}`
        );

    }


    // FRAME-LEVEL OPERATIONS ARE
    // ALREADY MEASURED COMPLETELY

    if (isFrameLevelProfileStage(stage)) {

        return sampledTimeMs;

    }


    // ESTIMATE TOTAL AIRCRAFT STAGE COST

    return sampledTimeMs * stride;

}


// ROTATING AIRCRAFT SAMPLER

export class AircraftProfileSampler {

    private readonly stride: number;

    private nextOffset = 0;

    private activeOffset = 0;

    private nextAircraftIndex = 0;


    constructor(
        stride: number =
            DEFAULT_AIRCRAFT_SAMPLE_STRIDE
    ) {

        validateSamplingStride(stride);

        this.stride = stride;

    }


    // GET CONFIGURED SAMPLING STRIDE

    getStride(): number {

        return this.stride;

    }


    // GET CURRENT FRAME OFFSET

    getActiveOffset(): number {

        return this.activeOffset;

    }


    // BEGIN DETAILED FRAME

    beginSampleFrame(): void {

        this.activeOffset =
            this.nextOffset;


        // ROTATE OFFSET FOR NEXT SAMPLE

        this.nextOffset =

            (this.nextOffset + 1) %
            this.stride;


        // FIRST AIRCRAFT TO INSTRUMENT

        this.nextAircraftIndex =
            this.activeOffset;

    }


    // CHECK WHETHER AIRCRAFT SHOULD
    // RECEIVE DETAILED TIMING

    shouldSampleAircraft(
        aircraftIndex: number
    ): boolean {

        if (
            aircraftIndex !==
            this.nextAircraftIndex
        ) {

            return false;

        }


        // ADVANCE TO NEXT SAMPLED AIRCRAFT

        this.nextAircraftIndex +=
            this.stride;

        return true;

    }


    // RESET SAMPLING STATE

    reset(): void {

        this.nextOffset = 0;

        this.activeOffset = 0;

        this.nextAircraftIndex = 0;

    }

}