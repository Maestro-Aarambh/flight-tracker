export const CPU_PROFILE_STAGES = [
    "cameraPreparation",
    "prediction",
    "geographicConversion",
    "projectionAndScaling",
    "lodSelection",
    "earthOcclusion",
    "frustumCulling",
    "orientation",
    "matrixWriting",
    "bufferScheduling",
] as const;


export type CPUProfileStage =
    typeof CPU_PROFILE_STAGES[number];


export interface CPUProfilerConfig {
    enabled: boolean;
    sampleEveryNFrames: number;
}


export interface CPUStageTiming {
    totalTimeMs: number;
    calls: number;
}


export interface CPUFrameProfile {
    frameNumber: number;
    detailedSample: boolean;
    totalTimeMs: number;
    stageTotalTimeMs: number;

    stages: Record<
        CPUProfileStage,
        CPUStageTiming
    >;
}


export const DEFAULT_CPU_PROFILER_CONFIG:
    CPUProfilerConfig = {
        enabled: false,
        sampleEveryNFrames: 60,
    };


// CREATE STAGE RECORD

function createStageRecord(): Record<
    CPUProfileStage,
    CPUStageTiming
> {
    return Object.fromEntries(
        CPU_PROFILE_STAGES.map((stage) => [
            stage,
            {
                totalTimeMs: 0,
                calls: 0,
            },
        ])
    ) as Record<
        CPUProfileStage,
        CPUStageTiming
    >;
}


// CREATE REUSABLE FRAME PROFILE

export function createCPUFrameProfile(): CPUFrameProfile {
    return {
        frameNumber: 0,
        detailedSample: false,
        totalTimeMs: 0,
        stageTotalTimeMs: 0,
        stages: createStageRecord(),
    };
}


// CPU PROFILER

export class CPUProfiler {

    private readonly config:
        CPUProfilerConfig;

    private readonly clock:
        () => number;

    private frameNumber = 0;

    private frameStartTime = 0;

    private frameActive = false;

    private detailedSample = false;

    private activeStage:
        CPUProfileStage | null = null;

    private stageStartTime = 0;

    private readonly stages =
        createStageRecord();


    // CONSTRUCTOR

    constructor(
        config: CPUProfilerConfig =
            DEFAULT_CPU_PROFILER_CONFIG,

        clock: () => number =
            () => performance.now()
    ) {

        if (
            !Number.isSafeInteger(
                config.sampleEveryNFrames
            ) ||
            config.sampleEveryNFrames <= 0
        ) {
            throw new RangeError(
                "Invalid profiling sample interval"
            );
        }

        this.config = { ...config };

        this.clock = clock;
    }


    // PROFILER STATUS

    isEnabled(): boolean {
        return this.config.enabled;
    }


    // DETAILED SAMPLING STATUS

    isDetailedSample(): boolean {
        return (
            this.frameActive &&
            this.detailedSample
        );
    }


    // BEGIN FRAME

    beginFrame(): boolean {

        if (!this.config.enabled) {
            return false;
        }

        if (this.frameActive) {
            throw new Error(
                "Previous profiling frame is still active"
            );
        }

        this.frameNumber++;

        this.detailedSample =
            this.frameNumber %
            this.config.sampleEveryNFrames === 0;

        this.activeStage = null;


        // RESET STAGE COUNTERS

        if (this.detailedSample) {
            for (
                const stage of CPU_PROFILE_STAGES
            ) {
                this.stages[stage].totalTimeMs = 0;

                this.stages[stage].calls = 0;
            }
        }


        // START FRAME TIMER

        this.frameStartTime =
            this.clock();

        this.frameActive = true;

        return this.detailedSample;
    }


    // BEGIN INDIVIDUAL STAGE

    beginStage(
        stage: CPUProfileStage
    ): void {

        if (!this.isDetailedSample()) {
            return;
        }

        if (this.activeStage !== null) {
            throw new Error(
                `Profiling stage already active: ${
                    this.activeStage
                }`
            );
        }

        this.activeStage = stage;

        this.stageStartTime =
            this.clock();
    }


    // END INDIVIDUAL STAGE

    endStage(): void {

        if (!this.isDetailedSample()) {
            return;
        }

        if (this.activeStage === null) {
            throw new Error(
                "No active profiling stage"
            );
        }

        const elapsed = Math.max(
            0,
            this.clock() -
                this.stageStartTime
        );

        const timing =
            this.stages[this.activeStage];

        timing.totalTimeMs += elapsed;

        timing.calls++;

        this.activeStage = null;
    }


    // COMPLETE FRAME

    endFrame(
        target?: CPUFrameProfile
    ): CPUFrameProfile | null {

        if (!this.config.enabled) {
            return null;
        }

        if (!this.frameActive) {
            throw new Error(
                "No active profiling frame"
            );
        }

        if (this.activeStage !== null) {
            throw new Error(
                `Unfinished profiling stage: ${
                    this.activeStage
                }`
            );
        }

        const totalTimeMs = Math.max(
            0,
            this.clock() -
                this.frameStartTime
        );


        // REUSE RESULT IF AVAILABLE

        const result =
            target ?? createCPUFrameProfile();

        let stageTotalTimeMs = 0;


        // COPY STAGE STATISTICS

        for (const stage of CPU_PROFILE_STAGES) {

            const destination =
                result.stages[stage];

            if (this.detailedSample) {

                const source =
                    this.stages[stage];

                destination.totalTimeMs =
                    source.totalTimeMs;

                destination.calls =
                    source.calls;

                stageTotalTimeMs +=
                    source.totalTimeMs;

            } else {

                destination.totalTimeMs = 0;

                destination.calls = 0;
            }
        }


        // WRITE FRAME STATISTICS

        result.frameNumber =
            this.frameNumber;

        result.detailedSample =
            this.detailedSample;

        result.totalTimeMs =
            totalTimeMs;

        result.stageTotalTimeMs =
            stageTotalTimeMs;


        // RESET FRAME LIFECYCLE

        this.frameActive = false;

        this.detailedSample = false;

        return result;
    }


    // RESET PROFILER

    reset(): void {

        this.frameNumber = 0;

        this.frameStartTime = 0;

        this.frameActive = false;

        this.detailedSample = false;

        this.activeStage = null;

        this.stageStartTime = 0;

        for (const stage of CPU_PROFILE_STAGES) {

            this.stages[stage].totalTimeMs = 0;

            this.stages[stage].calls = 0;
        }
    }
}