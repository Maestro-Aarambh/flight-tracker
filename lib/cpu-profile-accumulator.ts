import {

    CPU_PROFILE_STAGES,

    type CPUProfileStage,

    type CPUFrameProfile,

} from "./cpu-profiler";


// FRAME TIMING SUMMARY

export interface CPUTimeSummary {

    samples: number;

    totalTimeMs: number;

    averageTimeMs: number;

    p95TimeMs: number;

    minTimeMs: number;

    maxTimeMs: number;

}


// INDIVIDUAL STAGE SUMMARY

export interface CPUStageSummary {

    totalTimeMs: number;

    totalCalls: number;

    averageTimePerFrameMs: number;

    averageCallsPerFrame: number;

    averageTimePerCallMs: number;

    percentageOfStageTime: number;

}


// INTERVAL PROFILE SUMMARY

export interface CPUProfileSummary {

    totalFrames: number;

    normalFrames: CPUTimeSummary;

    detailedFrames: CPUTimeSummary;

    averageMeasuredStageTimeMs: number;

    averageUnattributedTimeMs: number;

    stages: Record<
        CPUProfileStage,
        CPUStageSummary
    >;

}


// INTERNAL STAGE ACCUMULATION

interface AccumulatedStage {

    totalTimeMs: number;

    calls: number;

}


// CREATE STAGE ACCUMULATORS

function createAccumulatedStages(): Record<
    CPUProfileStage,
    AccumulatedStage
> {

    return Object.fromEntries(

        CPU_PROFILE_STAGES.map(
            (stage) => [

                stage,

                {
                    totalTimeMs: 0,
                    calls: 0,
                },

            ]
        )

    ) as Record<
        CPUProfileStage,
        AccumulatedStage
    >;

}


// CALCULATE FRAME TIMING SUMMARY

function summarizeTimes(
    samples: number[]
): CPUTimeSummary {

    const count = samples.length;


    // HANDLE EMPTY SAMPLE SET

    if (count === 0) {

        return {

            samples: 0,

            totalTimeMs: 0,

            averageTimeMs: 0,

            p95TimeMs: 0,

            minTimeMs: 0,

            maxTimeMs: 0,

        };

    }


    // ACCUMULATE FRAME TIMINGS

    let totalTimeMs = 0;

    let minTimeMs = Infinity;

    let maxTimeMs = 0;


    for (const time of samples) {

        totalTimeMs += time;

        minTimeMs = Math.min(
            minTimeMs,
            time
        );

        maxTimeMs = Math.max(
            maxTimeMs,
            time
        );

    }


    // SORT EXISTING ARRAY IN PLACE
    //
    // Sample order is not needed after
    // interval statistics are calculated.

    samples.sort(
        (a, b) => a - b
    );


    // NEAREST-RANK P95

    const p95Index =
        Math.ceil(count * 0.95) - 1;


    return {

        samples: count,

        totalTimeMs,

        averageTimeMs:
            totalTimeMs / count,

        p95TimeMs:
            samples[p95Index],

        minTimeMs,

        maxTimeMs,

    };

}


// CPU PROFILE ACCUMULATOR

export class CPUProfileAccumulator {


    // REUSABLE SAMPLE STORAGE

    private readonly normalFrameTimes:
        number[] = [];

    private readonly detailedFrameTimes:
        number[] = [];


    // ACCUMULATED STAGE TIMINGS

    private readonly stages =
        createAccumulatedStages();

    private measuredStageTimeMs = 0;

    private unattributedTimeMs = 0;


    // RECORD FRAME

    record(
        profile: CPUFrameProfile
    ): void {


        // VALIDATE FRAME TIME

        if (
            !Number.isFinite(
                profile.totalTimeMs
            ) ||
            profile.totalTimeMs < 0
        ) {

            throw new RangeError(
                "Invalid CPU frame time"
            );

        }


        // ORDINARY FRAME

        if (!profile.detailedSample) {

            this.normalFrameTimes.push(
                profile.totalTimeMs
            );

            return;

        }


        // DETAILED FRAME

        this.detailedFrameTimes.push(
            profile.totalTimeMs
        );


        // ACCUMULATE INDIVIDUAL STAGES

        for (const stage of CPU_PROFILE_STAGES) {

            const source =
                profile.stages[stage];

            const target =
                this.stages[stage];

            target.totalTimeMs +=
                source.totalTimeMs;

            target.calls +=
                source.calls;

        }


        // TOTAL MEASURED STAGE TIME

        this.measuredStageTimeMs +=
            profile.stageTotalTimeMs;


        // TIME OUTSIDE INSTRUMENTED STAGES

        this.unattributedTimeMs +=
            Math.max(

                0,

                profile.totalTimeMs -
                profile.stageTotalTimeMs

            );

    }


    // NUMBER OF RECORDED FRAMES

    getFrameCount(): number {

        return (

            this.normalFrameTimes.length +

            this.detailedFrameTimes.length

        );

    }


    // GENERATE INTERVAL REPORT

    summarize(): CPUProfileSummary {


        const normalFrames =
            summarizeTimes(
                this.normalFrameTimes
            );

        const detailedFrames =
            summarizeTimes(
                this.detailedFrameTimes
            );

        const detailedCount =
            detailedFrames.samples;


        // CREATE STAGE SUMMARIES

        const stages = Object.fromEntries(

            CPU_PROFILE_STAGES.map(
                (stage) => {

                    const source =
                        this.stages[stage];


                    const averageTimePerFrameMs =

                        detailedCount > 0

                            ? source.totalTimeMs /
                                detailedCount

                            : 0;


                    const averageCallsPerFrame =

                        detailedCount > 0

                            ? source.calls /
                                detailedCount

                            : 0;


                    const averageTimePerCallMs =

                        source.calls > 0

                            ? source.totalTimeMs /
                                source.calls

                            : 0;


                    const percentageOfStageTime =

                        this.measuredStageTimeMs > 0

                            ? (
                                source.totalTimeMs /
                                this.measuredStageTimeMs
                            ) * 100

                            : 0;


                    const summary: CPUStageSummary = {

                        totalTimeMs:
                            source.totalTimeMs,

                        totalCalls:
                            source.calls,

                        averageTimePerFrameMs,

                        averageCallsPerFrame,

                        averageTimePerCallMs,

                        percentageOfStageTime,

                    };


                    return [
                        stage,
                        summary,
                    ];

                }
            )

        ) as Record<
            CPUProfileStage,
            CPUStageSummary
        >;


        // RETURN INDEPENDENT REPORT

        return {

            totalFrames:
                normalFrames.samples +
                detailedFrames.samples,

            normalFrames,

            detailedFrames,

            averageMeasuredStageTimeMs:

                detailedCount > 0

                    ? this.measuredStageTimeMs /
                        detailedCount

                    : 0,

            averageUnattributedTimeMs:

                detailedCount > 0

                    ? this.unattributedTimeMs /
                        detailedCount

                    : 0,

            stages,

        };

    }


    // RESET INTERVAL

    reset(): void {


        // REUSE EXISTING ARRAYS

        this.normalFrameTimes.length = 0;

        this.detailedFrameTimes.length = 0;


        // RESET STAGE ACCUMULATORS

        for (const stage of CPU_PROFILE_STAGES) {

            this.stages[stage].totalTimeMs = 0;

            this.stages[stage].calls = 0;

        }


        this.measuredStageTimeMs = 0;

        this.unattributedTimeMs = 0;

    }


    // GENERATE REPORT AND START NEW INTERVAL

    summarizeAndReset(): CPUProfileSummary {

        const summary =
            this.summarize();

        this.reset();

        return summary;

    }

}