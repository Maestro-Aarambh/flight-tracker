import type { Flight } from "../flight";


// =============================================
// SUPPORTED TELEMETRY PROVIDERS
// =============================================

export type TelemetryProviderId =
    | "opensky"
    | "adsblol";


// =============================================
// GEOGRAPHIC QUERY
// =============================================

export interface TelemetryBoundingBox {

    readonly minLatitude: number;

    readonly maxLatitude: number;

    readonly minLongitude: number;

    readonly maxLongitude: number;

}


// =============================================
// TELEMETRY REQUEST
// =============================================

export interface TelemetryRequest {

    readonly bounds?: TelemetryBoundingBox;

    readonly signal?: AbortSignal;

}


// =============================================
// PROVIDER CAPABILITIES
// =============================================

export interface TelemetryProviderCapabilities {

    readonly supportsGlobalSnapshot: boolean;

    readonly supportsRegionalSnapshot: boolean;

    readonly supportsAircraftLookup: boolean;

}


// =============================================
// NORMALIZED TELEMETRY SNAPSHOT
// =============================================

export interface TelemetrySnapshot {

    readonly provider: TelemetryProviderId;

    // Timestamp associated with provider data
    readonly snapshotTime: number;

    // Local time when the response was received
    readonly receivedAt: number;

    readonly flights: readonly Flight[];

}


// =============================================
// PROVIDER INTERFACE
// =============================================

export interface TelemetryProvider {

    readonly id: TelemetryProviderId;

    readonly capabilities:
        TelemetryProviderCapabilities;


    fetchSnapshot(

        request?: TelemetryRequest

    ): Promise<TelemetrySnapshot>;

}