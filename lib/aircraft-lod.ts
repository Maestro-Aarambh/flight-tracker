// LOD CONFIGURATION

export const AIRCRAFT_LOD_CONFIG = {
    lowThresholdPixels: 12,
    highThresholdPixels: 18,
    initialThresholdPixels: 15,
} as const;


// LOD TYPES

export type AircraftLOD = "low" | "detailed";


// PROJECTED MODEL SIZE

export function calculateProjectedAircraftSize(
    modelScale: number,
    cameraDepth: number,
    viewportHeight: number,
    projectionFactor: number
): number {

    if (
        !Number.isFinite(modelScale) ||
        !Number.isFinite(cameraDepth) ||
        !Number.isFinite(viewportHeight) ||
        !Number.isFinite(projectionFactor) ||
        modelScale < 0 ||
        cameraDepth <= 0 ||
        viewportHeight <= 0 ||
        projectionFactor <= 0
    ) {
        return Number.NaN;
    }

    const visibleWorldHeight =
        cameraDepth * projectionFactor;

    const projectedSize =
        modelScale *
        viewportHeight /
        visibleWorldHeight;

    return projectedSize;
}


// SELECT AIRCRAFT LOD

export function selectAircraftLOD(
    projectedSize: number,
    previousLOD?: AircraftLOD
): AircraftLOD {

    // INVALID PROJECTION
    //
    // Preserve the previous geometry.
    // Otherwise use detailed geometry.

    if (
        !Number.isFinite(projectedSize) ||
        projectedSize < 0
    ) {
        return previousLOD ?? "detailed";
    }


    // SMALL AIRCRAFT

    if (
        projectedSize <=
        AIRCRAFT_LOD_CONFIG.lowThresholdPixels
    ) {
        return "low";
    }


    // LARGE AIRCRAFT

    if (
        projectedSize >=
        AIRCRAFT_LOD_CONFIG.highThresholdPixels
    ) {
        return "detailed";
    }


    // HYSTERESIS ZONE

    if (previousLOD !== undefined) {
        return previousLOD;
    }


    // INITIAL LOD SELECTION

    return projectedSize >=
        AIRCRAFT_LOD_CONFIG.initialThresholdPixels

        ? "detailed"

        : "low";
}