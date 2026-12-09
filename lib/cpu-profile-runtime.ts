import {
    CPUProfiler,
    createCPUFrameProfile,
} from "./cpu-profiler";

import {
    CPUProfileAccumulator,
} from "./cpu-profile-accumulator";

import {
    AircraftProfileSampler,
    DEFAULT_AIRCRAFT_SAMPLE_STRIDE,
} from "./aircraft-profile-sampling";


// ENVIRONMENT CONFIGURATION

export const CPU_PROFILING_ENABLED =
    process.env.NEXT_PUBLIC_ENABLE_CPU_PROFILER === "true" &&
    process.env.NEXT_PUBLIC_ENABLE_PERF_MONITOR === "true";


export const CPU_PROFILE_SAMPLE_INTERVAL = 60;

export const CPU_PROFILE_AIRCRAFT_STRIDE =
    DEFAULT_AIRCRAFT_SAMPLE_STRIDE;


// SHARED CPU PROFILER

export const aircraftCPUProfiler =
    new CPUProfiler({
        enabled: CPU_PROFILING_ENABLED,
        sampleEveryNFrames:
            CPU_PROFILE_SAMPLE_INTERVAL,
    });


// SHARED AIRCRAFT SAMPLER

export const aircraftCPUProfileSampler =
    new AircraftProfileSampler(
        CPU_PROFILE_AIRCRAFT_STRIDE
    );


// SHARED PROFILE ACCUMULATOR

export const aircraftCPUProfileAccumulator =
    new CPUProfileAccumulator();


// REUSABLE FRAME PROFILE

export const reusableAircraftCPUProfile =
    createCPUFrameProfile();


// BEGIN CPU PROFILE FRAME

export function beginAircraftCPUFrame(): boolean {

    const detailedSample =
        aircraftCPUProfiler.beginFrame();

    if (detailedSample) {

        aircraftCPUProfileSampler
            .beginSampleFrame();
    }

    return detailedSample;
}


// COMPLETE AND RECORD FRAME

export function recordAircraftCPUFrame(): void {

    const profile =
        aircraftCPUProfiler.endFrame(
            reusableAircraftCPUProfile
        );

    if (profile) {

        aircraftCPUProfileAccumulator.record(
            profile
        );
    }
}


// RESET PROFILING LIFECYCLE

export function resetAircraftCPUProfiling(): void {

    aircraftCPUProfiler.reset();

    aircraftCPUProfileSampler.reset();
}