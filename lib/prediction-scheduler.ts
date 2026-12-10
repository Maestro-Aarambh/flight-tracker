// SIMULATION TIERS

export type SimulationTier =
    | "close"
    | "regional"
    | "continental"
    | "global";


// SIMULATION POLICY INTERFACE

export interface SimulationPolicy {

    readonly tier: SimulationTier;

    readonly frequencyHz: number;

    readonly intervalSeconds: number;

}


// ADAPTIVE SIMULATION CONFIGURATION

export const SIMULATION_CONFIG = {

    close: {
        maxCameraDistance: 8,
        frequencyHz: 30,
    },

    regional: {
        maxCameraDistance: 12,
        frequencyHz: 20,
    },

    continental: {
        maxCameraDistance: 18,
        frequencyHz: 10,
    },

    global: {
        frequencyHz: 5,
    },

} as const;


// VALIDATE SIMULATION FREQUENCY

export function frequencyToInterval(
    frequencyHz: number
): number {

    if (
        !Number.isFinite(frequencyHz) ||
        frequencyHz <= 0
    ) {

        throw new RangeError(
            `Invalid simulation frequency: ${frequencyHz}`
        );

    }

    return 1 / frequencyHz;

}


// PRECOMPUTED SIMULATION POLICIES
//
// These objects are created once rather than
// allocated repeatedly inside the render loop.

export const SIMULATION_POLICIES:
    Readonly<Record<SimulationTier, SimulationPolicy>> = {

    close: {

        tier: "close",

        frequencyHz:
            SIMULATION_CONFIG.close.frequencyHz,

        intervalSeconds:

            frequencyToInterval(
                SIMULATION_CONFIG.close.frequencyHz
            ),

    },

    regional: {

        tier: "regional",

        frequencyHz:
            SIMULATION_CONFIG.regional.frequencyHz,

        intervalSeconds:

            frequencyToInterval(
                SIMULATION_CONFIG.regional.frequencyHz
            ),

    },

    continental: {

        tier: "continental",

        frequencyHz:
            SIMULATION_CONFIG.continental.frequencyHz,

        intervalSeconds:

            frequencyToInterval(
                SIMULATION_CONFIG.continental.frequencyHz
            ),

    },

    global: {

        tier: "global",

        frequencyHz:
            SIMULATION_CONFIG.global.frequencyHz,

        intervalSeconds:

            frequencyToInterval(
                SIMULATION_CONFIG.global.frequencyHz
            ),

    },

};


// SELECT SIMULATION POLICY

export function selectSimulationPolicy(
    cameraDistance: number
): SimulationPolicy {


    // INVALID CAMERA DISTANCE
    //
    // Use the highest simulation frequency
    // as a conservative accuracy fallback.

    if (
        !Number.isFinite(cameraDistance) ||
        cameraDistance <= 0
    ) {

        return SIMULATION_POLICIES.close;

    }


    // CLOSE-UP VIEW

    if (
        cameraDistance <=
        SIMULATION_CONFIG.close.maxCameraDistance
    ) {

        return SIMULATION_POLICIES.close;

    }


    // REGIONAL VIEW

    if (
        cameraDistance <=
        SIMULATION_CONFIG.regional.maxCameraDistance
    ) {

        return SIMULATION_POLICIES.regional;

    }


    // CONTINENTAL VIEW

    if (
        cameraDistance <=
        SIMULATION_CONFIG.continental.maxCameraDistance
    ) {

        return SIMULATION_POLICIES.continental;

    }


    // GLOBAL VIEW

    return SIMULATION_POLICIES.global;

}


// DETECT SIMULATION POLICY CHANGES

export function hasSimulationPolicyChanged(

    previousPolicy: SimulationPolicy | null,

    currentPolicy: SimulationPolicy

): boolean {

    if (previousPolicy === null) {

        return true;

    }

    return (

        previousPolicy.tier !==
        currentPolicy.tier

        ||

        previousPolicy.frequencyHz !==
        currentPolicy.frequencyHz

    );

}