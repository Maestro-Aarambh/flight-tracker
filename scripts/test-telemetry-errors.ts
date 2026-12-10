import assert from "node:assert/strict";

import {

    TelemetryProviderError,

    isTelemetryProviderError,

    isRetryableTelemetryCode,

    classifyTelemetryHTTPStatus,

    parseRetryAfterMs,

    createTelemetryHTTPError,

    normalizeTelemetryError,

} from "../lib/telemetry/errors";


let passedTests = 0;

function test(
    name: string,
    run: () => void
): void {

    run();

    passedTests++;

    console.log(`PASS: ${name}`);

}


// =============================================
// ERROR CONSTRUCTION
// =============================================

test("Standard error construction", () => {

    const error = new TelemetryProviderError({

        provider: "opensky",

        code: "RATE_LIMITED",

        message: "Rate limited",

        statusCode: 429,

        retryAfterMs: 60_000,

    });

    assert.equal(error.provider, "opensky");

    assert.equal(error.code, "RATE_LIMITED");

    assert.equal(error.statusCode, 429);

    assert.equal(error.retryAfterMs, 60_000);

    assert.equal(error.retryable, true);

});


test("Native Error inheritance", () => {

    const error = new TelemetryProviderError({

        provider: "adsblol",

        code: "INVALID_RESPONSE",

        message: "Invalid data",

    });

    assert.ok(error instanceof Error);

    assert.equal(error.name, "TelemetryProviderError");

});


test("Error cause preserved", () => {

    const cause = new Error("Original error");

    const error = new TelemetryProviderError({

        provider: "opensky",

        code: "UNKNOWN_ERROR",

        message: "Unexpected failure",

        cause,

    });

    assert.equal(error.cause, cause);

});


test("Telemetry error type guard", () => {

    const error = createTelemetryHTTPError(
        "opensky",
        429
    );

    assert.equal(
        isTelemetryProviderError(error),
        true
    );

    assert.equal(
        isTelemetryProviderError(new Error()),
        false
    );

    assert.equal(
        isTelemetryProviderError(null),
        false
    );

});


// =============================================
// RETRY CLASSIFICATION
// =============================================

test("Retryable errors", () => {

    assert.equal(
        isRetryableTelemetryCode("RATE_LIMITED"),
        true
    );

    assert.equal(
        isRetryableTelemetryCode("NETWORK_ERROR"),
        true
    );

    assert.equal(
        isRetryableTelemetryCode("REQUEST_TIMEOUT"),
        true
    );

    assert.equal(
        isRetryableTelemetryCode("PROVIDER_UNAVAILABLE"),
        true
    );

});


test("Non-retryable errors", () => {

    assert.equal(
        isRetryableTelemetryCode("ACCESS_DENIED"),
        false
    );

    assert.equal(
        isRetryableTelemetryCode("INVALID_RESPONSE"),
        false
    );

    assert.equal(
        isRetryableTelemetryCode("BUDGET_EXHAUSTED"),
        false
    );

    assert.equal(
        isRetryableTelemetryCode("REQUEST_CANCELLED"),
        false
    );

});


// =============================================
// HTTP CLASSIFICATION
// =============================================

test("HTTP 401 authentication failure", () => {

    assert.equal(

        classifyTelemetryHTTPStatus(401),

        "AUTHENTICATION_FAILED"

    );

});


test("HTTP 403 access denied", () => {

    assert.equal(

        classifyTelemetryHTTPStatus(403),

        "ACCESS_DENIED"

    );

});


test("HTTP 429 rate limit", () => {

    assert.equal(

        classifyTelemetryHTTPStatus(429),

        "RATE_LIMITED"

    );

});


test("HTTP 408 timeout", () => {

    assert.equal(

        classifyTelemetryHTTPStatus(408),

        "REQUEST_TIMEOUT"

    );

});


test("HTTP 5xx provider failure", () => {

    for (const status of [500, 502, 503, 504]) {

        assert.equal(

            classifyTelemetryHTTPStatus(status),

            "PROVIDER_UNAVAILABLE"

        );

    }

});


test("HTTP invalid request classification", () => {

    for (const status of [400, 404, 422]) {

        assert.equal(

            classifyTelemetryHTTPStatus(status),

            "INVALID_REQUEST"

        );

    }

});


test("Unknown HTTP status classification", () => {

    assert.equal(

        classifyTelemetryHTTPStatus(200),

        "UNKNOWN_ERROR"

    );

});


// =============================================
// RETRY-AFTER PARSING
// =============================================

test("Numeric Retry-After parsing", () => {

    assert.equal(
        parseRetryAfterMs("120"),
        120_000
    );

});


test("Zero Retry-After parsing", () => {

    assert.equal(
        parseRetryAfterMs("0"),
        0
    );

});


test("Whitespace Retry-After parsing", () => {

    assert.equal(
        parseRetryAfterMs(" 30 "),
        30_000
    );

});


test("HTTP date Retry-After parsing", () => {

    const now =
        Date.parse("2026-12-10T00:00:00Z");

    const future =
        new Date(now + 60_000).toUTCString();

    assert.equal(

        parseRetryAfterMs(future, now),

        60_000

    );

});


test("Expired HTTP Retry-After date", () => {

    const now =
        Date.parse("2026-12-10T00:00:00Z");

    const past =
        new Date(now - 60_000).toUTCString();

    assert.equal(

        parseRetryAfterMs(past, now),

        0

    );

});


test("Invalid Retry-After rejected", () => {

    for (const value of [

        "",

        "abc",

        "-1",

        "1.5",

        "Infinity",

    ]) {

        assert.equal(

            parseRetryAfterMs(value),

            undefined

        );

    }

});


test("Missing Retry-After handled", () => {

    assert.equal(
        parseRetryAfterMs(undefined),
        undefined
    );

    assert.equal(
        parseRetryAfterMs(null),
        undefined
    );

});


test("Excessive Retry-After rejected", () => {

    assert.equal(

        parseRetryAfterMs("999999999999999999999"),

        undefined

    );

});


// =============================================
// HTTP ERROR CREATION
// =============================================

test("HTTP error creation", () => {

    const error = createTelemetryHTTPError(

        "adsblol",

        429,

        "90"

    );

    assert.equal(error.provider, "adsblol");

    assert.equal(error.code, "RATE_LIMITED");

    assert.equal(error.statusCode, 429);

    assert.equal(error.retryAfterMs, 90_000);

    assert.equal(error.retryable, true);

});


// =============================================
// ERROR NORMALIZATION
// =============================================

test("Existing telemetry error preserved", () => {

    const original =
        createTelemetryHTTPError("opensky", 503);

    assert.equal(

        normalizeTelemetryError("opensky", original),

        original

    );

});


test("Timeout error normalization", () => {

    const error = new Error("Timeout");

    error.name = "TimeoutError";

    const normalized =
        normalizeTelemetryError("opensky", error);

    assert.equal(
        normalized.code,
        "REQUEST_TIMEOUT"
    );

    assert.equal(normalized.retryable, true);

});


test("Cancellation error normalization", () => {

    const error = new Error("Cancelled");

    error.name = "AbortError";

    const normalized =
        normalizeTelemetryError("adsblol", error);

    assert.equal(
        normalized.code,
        "REQUEST_CANCELLED"
    );

    assert.equal(normalized.retryable, false);

});


test("Unknown error normalization", () => {

    const original = new Error("Unexpected failure");

    const normalized =
        normalizeTelemetryError("opensky", original);

    assert.equal(
        normalized.code,
        "UNKNOWN_ERROR"
    );

    assert.equal(normalized.cause, original);

});


test("Non-Error thrown value normalization", () => {

    const normalized =
        normalizeTelemetryError(
            "adsblol",
            "Unexpected value"
        );

    assert.equal(
        normalized.code,
        "UNKNOWN_ERROR"
    );

    assert.equal(
        normalized.cause,
        "Unexpected value"
    );

});


console.log(

    `\nAll ${passedTests} telemetry error tests passed.`

);