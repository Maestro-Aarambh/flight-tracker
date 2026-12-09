export interface AircraftRenderStats {

    fetchedAircraftCount: number;

    occlusionCulledCount: number;

    frustumCulledCount: number;

    renderedAircraftCount: number;

    capacityCulledCount: number;

}


export const aircraftRenderStats: AircraftRenderStats = {

    fetchedAircraftCount: 0,

    occlusionCulledCount: 0,

    frustumCulledCount: 0,

    renderedAircraftCount: 0,

    capacityCulledCount: 0,

};