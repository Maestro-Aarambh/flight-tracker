export interface AircraftRenderStats {

    // AIRCRAFT COUNTS

    fetchedAircraftCount: number;

    occlusionCulledCount: number;
    frustumCulledCount: number;
    capacityCulledCount: number;

    renderedAircraftCount: number;


    // LEVEL OF DETAIL

    lowPolyAircraftCount: number;
    detailedAircraftCount: number;

    lodTransitionCount: number;


    // TRIANGLE STATISTICS

    aircraftTriangleCount: number;
    aircraftTrianglesWithoutLOD: number;
    lodTrianglesSaved: number;


    // INSTANCE BUFFER STATISTICS

    lowPolyMatrixUploadBytes: number;
    detailedMatrixUploadBytes: number;

    matrixUploadBytes: number;
    matrixFullUploadBytes: number;
    matrixUploadBytesSaved: number;

    matrixAllocatedBytes: number;

    partialMatrixUploadEnabled: boolean;
}


export const aircraftRenderStats: AircraftRenderStats = {

    fetchedAircraftCount: 0,

    occlusionCulledCount: 0,
    frustumCulledCount: 0,
    capacityCulledCount: 0,

    renderedAircraftCount: 0,

    lowPolyAircraftCount: 0,
    detailedAircraftCount: 0,

    lodTransitionCount: 0,

    aircraftTriangleCount: 0,
    aircraftTrianglesWithoutLOD: 0,
    lodTrianglesSaved: 0,

    lowPolyMatrixUploadBytes: 0,
    detailedMatrixUploadBytes: 0,

    matrixUploadBytes: 0,
    matrixFullUploadBytes: 0,
    matrixUploadBytesSaved: 0,

    matrixAllocatedBytes: 0,

    partialMatrixUploadEnabled: true,
};