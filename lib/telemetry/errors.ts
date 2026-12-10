import type {
    TelemetryProviderId,
} from "./types";


// =============================================
// STANDARDIZED ERROR CODES
// =============================================

export type TelemetryErrorCode =
    | "AUTHENTICATION_FAILED"
    | "ACCESS_DENIED"
    | "RATE_LIMITED"
    | "BUDGET_EXHAUSTED"
    | "NETWORK_ERROR"
    | "REQUEST_TIMEOUT"
    | "PROVIDER_UNAVAILABLE"
    | "INVALID_RESPONSE"
    | "INVALID_REQUEST"
    | "UNSUPPORTED_OPERATION"
    | "REQUEST_CANCELLED"
    | "UNKNOWN_ERROR";


// =============================================
// ERROR OPTIONS
// =============================================

export interface TelemetryErrorOptions {

    readonly provider: TelemetryProviderId;

    readonly code: TelemetryErrorCode;

    readonly message: string;

    readonly statusCode?: number;

    readonly retryAfterMs?: number;

    readonly cause?: unknown;

}


// =============================================
// RETRYABLE ERROR CLASSIFICATION
// =============================================

export function isRetryableTelemetryCode(
    code: TelemetryErrorCode
): boolean {

    switch (code) {

        case "RATE_LIMITED":

        case "NETWORK_ERROR":

        case "REQUEST_TIMEOUT":

        case "PROVIDER_UNAVAILABLE":

            return true;

        default:

            return false;

    }

}


// =============================================
// STANDARD TELEMETRY PROVIDER ERROR
// =============================================

export class TelemetryProviderError extends Error {

    readonly provider: TelemetryProviderId;

    readonly code: TelemetryErrorCode;

    readonly statusCode: number | undefined;

    readonly retryAfterMs: number | undefined;

    readonly retryable: boolean;


    constructor(options: TelemetryErrorOptions) {

        super(options.message, {
            cause: options.cause,
        });

        this.name = "TelemetryProviderError";

        this.provider = options.provider;

        this.code = options.code;

        this.statusCode = options.statusCode;

        this.retryAfterMs = options.retryAfterMs;

        this.retryable =
            isRetryableTelemetryCode(
                options.code
            );

    }

}


// =============================================
// ERROR TYPE GUARD
// =============================================

export function isTelemetryProviderError(
    error: unknown
): error is TelemetryProviderError {

    return error instanceof TelemetryProviderError;

}


// =============================================
// HTTP STATUS CLASSIFICATION
// =============================================

export function classifyTelemetryHTTPStatus(
    statusCode: number
): TelemetryErrorCode {

    if (statusCode === 401) {

        return "AUTHENTICATION_FAILED";

    }

    if (statusCode === 403) {

        return "ACCESS_DENIED";

    }

    if (statusCode === 429) {

        return "RATE_LIMITED";

    }

    if (statusCode === 408) {

        return "REQUEST_TIMEOUT";

    }

    if (statusCode >= 500 && statusCode < 600) {

        return "PROVIDER_UNAVAILABLE";

    }

    if (statusCode >= 400 && statusCode < 500) {

        return "INVALID_REQUEST";

    }

    return "UNKNOWN_ERROR";

}


// =============================================
// RETRY-AFTER HEADER PARSING
// =============================================

export function parseRetryAfterMs(

    value: string | null | undefined,

    currentTimeMs: number = Date.now()

): number | undefined {

    if (!value) {

        return undefined;

    }

    const normalized = value.trim();

    if (!normalized) {

        return undefined;

    }


    // NUMERIC DELAY IN SECONDS

    if (/^\d+$/.test(normalized)) {

        const milliseconds =
            Number(normalized) * 1000;

        return Number.isSafeInteger(milliseconds)

            ? milliseconds

            : undefined;

    }


    // HTTP DATE FORMAT

    const httpDatePattern =
        /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/;

    if (!httpDatePattern.test(normalized)) {

        return undefined;

    }

    const timestamp =
        Date.parse(normalized);

    if (

        !Number.isFinite(timestamp) ||

        !Number.isFinite(currentTimeMs)

    ) {

        return undefined;

    }

    return Math.max(

        0,

        timestamp - currentTimeMs

    );

}


// =============================================
// CREATE ERROR FROM HTTP RESPONSE
// =============================================

export function createTelemetryHTTPError(

    provider: TelemetryProviderId,

    statusCode: number,

    retryAfterHeader?: string | null,

    currentTimeMs: number = Date.now()

): TelemetryProviderError {

    return new TelemetryProviderError({

        provider,

        code:
            classifyTelemetryHTTPStatus(
                statusCode
            ),

        message:
            `${provider} request failed with HTTP ${statusCode}`,

        statusCode,

        retryAfterMs:
            parseRetryAfterMs(

                retryAfterHeader,

                currentTimeMs

            ),

    });

}


// =============================================
// NORMALIZE UNKNOWN ERRORS
// =============================================

export function normalizeTelemetryError(

    provider: TelemetryProviderId,

    error: unknown

): TelemetryProviderError {

    // PRESERVE STANDARDIZED ERRORS

    if (isTelemetryProviderError(error)) {

        return error;

    }


    // CLASSIFY KNOWN ERROR TYPES

    if (error instanceof Error) {

        if (error.name === "TimeoutError") {

            return new TelemetryProviderError({

                provider,

                code: "REQUEST_TIMEOUT",

                message:
                    `${provider} request timed out`,

                cause: error,

            });

        }


        if (error.name === "AbortError") {

            return new TelemetryProviderError({

                provider,

                code: "REQUEST_CANCELLED",

                message:
                    `${provider} request cancelled`,

                cause: error,

            });

        }

    }


    // UNKNOWN FAILURE

    return new TelemetryProviderError({

        provider,

        code: "UNKNOWN_ERROR",

        message:
            `${provider} encountered an unexpected error`,

        cause: error,

    });

}