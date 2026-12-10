import { z } from "zod";

import type {
    TelemetryProviderId,
} from "./types";


// =============================================
// TELEMETRY OPERATING MODES
// =============================================

export type TelemetryMode =
    | "single"
    | "failover"
    | "hybrid";


// =============================================
// PROVIDER CONFIGURATION INTERFACES
// =============================================

export interface BaseProviderConfig {
    readonly enabled: boolean;

    readonly pollIntervalMs: number;

    readonly requestTimeoutMs: number;

    readonly dailyRequestBudget: number;
}


export interface OpenSkyProviderConfig
    extends BaseProviderConfig {

    readonly clientId: string;

    readonly clientSecret: string;

    readonly globalRequestCost: number;
}


export interface AdsblolProviderConfig
    extends BaseProviderConfig {

    readonly apiKey: string | undefined;
}


// =============================================
// COMPLETE TELEMETRY CONFIGURATION
// =============================================

export interface TelemetryConfig {

    readonly mode: TelemetryMode;

    readonly primaryProvider: TelemetryProviderId;

    readonly fallbackProvider: TelemetryProviderId | null;

    readonly providers: {

        readonly opensky: OpenSkyProviderConfig;

        readonly adsblol: AdsblolProviderConfig;

    };
}


// =============================================
// ENVIRONMENT VALIDATION UTILITIES
// =============================================

const booleanString = z
    .enum(["true", "false"])
    .transform(value => value === "true");


const providerIdSchema = z.enum([
    "opensky",
    "adsblol",
]);


const positiveInteger = z.coerce
    .number()
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER);


const pollIntervalSchema = z.coerce
    .number()
    .int()
    .min(1000)
    .max(86_400_000);


const timeoutSchema = z.coerce
    .number()
    .int()
    .min(1000)
    .max(120_000);


// =============================================
// ENVIRONMENT SCHEMA
// =============================================

const telemetryEnvironmentSchema = z.object({

    // OPERATING MODE

    TELEMETRY_MODE: z.enum([
        "single",
        "failover",
        "hybrid",
    ]).default("single"),


    TELEMETRY_PRIMARY_PROVIDER:
        providerIdSchema.default("opensky"),


    TELEMETRY_FALLBACK_PROVIDER:
        providerIdSchema.optional(),


    // =========================================
    // OPENSKY
    // =========================================

    OPENSKY_ENABLED:
        booleanString.default(true),


    OPENSKY_CLIENT_ID:
        z.string().trim().default(""),


    OPENSKY_CLIENT_SECRET:
        z.string().trim().default(""),


    OPENSKY_POLL_INTERVAL_MS:
        pollIntervalSchema.default(120_000),


    OPENSKY_REQUEST_TIMEOUT_MS:
        timeoutSchema.default(30_000),


    OPENSKY_DAILY_CREDIT_BUDGET:
        positiveInteger.default(4000),


    OPENSKY_GLOBAL_REQUEST_COST:
        positiveInteger.default(4),


    // =========================================
    // ADSB.LOL
    // =========================================

    ADSBLOL_ENABLED:
        booleanString.default(false),


    ADSBLOL_API_KEY:
        z.string().trim().optional(),


    ADSBLOL_POLL_INTERVAL_MS:
        pollIntervalSchema.default(180_000),


    ADSBLOL_REQUEST_TIMEOUT_MS:
        timeoutSchema.default(30_000),


    ADSBLOL_DAILY_REQUEST_BUDGET:
        positiveInteger.default(500),

});


// =============================================
// CONFIGURATION LOADER
// =============================================

export function loadTelemetryConfig(
    environment: Record<string, string | undefined>
): TelemetryConfig {


    // VALIDATE ENVIRONMENT

    const env =
        telemetryEnvironmentSchema.parse(environment);


    // NORMALIZE PROVIDER CONFIGURATION

    const config: TelemetryConfig = {

        mode:
            env.TELEMETRY_MODE,

        primaryProvider:
            env.TELEMETRY_PRIMARY_PROVIDER,

        fallbackProvider:
            env.TELEMETRY_FALLBACK_PROVIDER ?? null,

        providers: {

            opensky: {

                enabled:
                    env.OPENSKY_ENABLED,

                clientId:
                    env.OPENSKY_CLIENT_ID,

                clientSecret:
                    env.OPENSKY_CLIENT_SECRET,

                pollIntervalMs:
                    env.OPENSKY_POLL_INTERVAL_MS,

                requestTimeoutMs:
                    env.OPENSKY_REQUEST_TIMEOUT_MS,

                dailyRequestBudget:
                    env.OPENSKY_DAILY_CREDIT_BUDGET,

                globalRequestCost:
                    env.OPENSKY_GLOBAL_REQUEST_COST,

            },


            adsblol: {

                enabled:
                    env.ADSBLOL_ENABLED,

                apiKey:
                    env.ADSBLOL_API_KEY || undefined,

                pollIntervalMs:
                    env.ADSBLOL_POLL_INTERVAL_MS,

                requestTimeoutMs:
                    env.ADSBLOL_REQUEST_TIMEOUT_MS,

                dailyRequestBudget:
                    env.ADSBLOL_DAILY_REQUEST_BUDGET,

            },

        },

    };


    validateTelemetryConfig(config);

    return config;

}


// =============================================
// CROSS-PROVIDER CONFIGURATION VALIDATION
// =============================================

export function validateTelemetryConfig(
    config: TelemetryConfig
): void {


    // PRIMARY PROVIDER MUST BE ENABLED

    if (!config.providers[config.primaryProvider].enabled) {

        throw new Error(
            `Primary provider "${config.primaryProvider}" is disabled`
        );

    }


    // VALIDATE FALLBACK PROVIDER

    if (config.fallbackProvider !== null) {

        if (
            config.primaryProvider === config.fallbackProvider
        ) {

            throw new Error(
                "Primary and fallback providers must be different"
            );

        }


        if (
            !config.providers[config.fallbackProvider].enabled
        ) {

            throw new Error(
                `Fallback provider "${config.fallbackProvider}" is disabled`
            );

        }

    }


    // FAILOVER MODE REQUIRES FALLBACK

    if (
        config.mode === "failover" &&
        config.fallbackProvider === null
    ) {

        throw new Error(
            "Failover mode requires a fallback provider"
        );

    }


    // HYBRID MODE REQUIRES MULTIPLE PROVIDERS

    if (
        config.mode === "hybrid" &&
        (
            !config.providers.opensky.enabled ||
            !config.providers.adsblol.enabled
        )
    ) {

        throw new Error(
            "Hybrid mode requires both providers to be enabled"
        );

    }


    // VALIDATE OPENSKY CREDENTIALS

    if (config.providers.opensky.enabled) {

        const opensky =
            config.providers.opensky;

        if (!opensky.clientId || !opensky.clientSecret) {

            throw new Error(
                "OpenSky is enabled but OAuth credentials are missing"
            );

        }


        if (
            opensky.globalRequestCost >
            opensky.dailyRequestBudget
        ) {

            throw new Error(
                "OpenSky global request cost exceeds its daily credit budget"
            );

        }

    }

}