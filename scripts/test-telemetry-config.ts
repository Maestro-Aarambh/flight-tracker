import assert from "node:assert/strict";

import {
    loadTelemetryConfig,
} from "../lib/telemetry/config";


// =============================================
// TEST ENVIRONMENT FIXTURE
// =============================================

const baseEnvironment = {

    OPENSKY_CLIENT_ID: "test-client-id",

    OPENSKY_CLIENT_SECRET: "test-client-secret",

};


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
// DEFAULT CONFIGURATION
// =============================================

test("Default telemetry mode", () => {

    const config =
        loadTelemetryConfig(baseEnvironment);

    assert.equal(config.mode, "single");

});


test("Default primary provider", () => {

    const config =
        loadTelemetryConfig(baseEnvironment);

    assert.equal(
        config.primaryProvider,
        "opensky"
    );

});


test("Default fallback provider", () => {

    const config =
        loadTelemetryConfig(baseEnvironment);

    assert.equal(config.fallbackProvider, null);

});


test("OpenSky enabled by default", () => {

    const config =
        loadTelemetryConfig(baseEnvironment);

    assert.equal(
        config.providers.opensky.enabled,
        true
    );

});


test("ADSB.lol disabled by default", () => {

    const config =
        loadTelemetryConfig(baseEnvironment);

    assert.equal(
        config.providers.adsblol.enabled,
        false
    );

});


// =============================================
// POLLING CONFIGURATION
// =============================================

test("Default OpenSky polling interval", () => {

    const config =
        loadTelemetryConfig(baseEnvironment);

    assert.equal(
        config.providers.opensky.pollIntervalMs,
        120_000
    );

});


test("Default ADSB.lol polling interval", () => {

    const config =
        loadTelemetryConfig(baseEnvironment);

    assert.equal(
        config.providers.adsblol.pollIntervalMs,
        180_000
    );

});


test("Custom polling interval", () => {

    const config = loadTelemetryConfig({

        ...baseEnvironment,

        OPENSKY_POLL_INTERVAL_MS: "90000",

    });

    assert.equal(
        config.providers.opensky.pollIntervalMs,
        90_000
    );

});


test("Invalid polling intervals rejected", () => {

    for (const value of [
        "-100",
        "0",
        "500",
        "abc",
        "1000.5",
    ]) {

        assert.throws(() =>

            loadTelemetryConfig({

                ...baseEnvironment,

                OPENSKY_POLL_INTERVAL_MS: value,

            })

        );

    }

});


// =============================================
// PROVIDER VALIDATION
// =============================================

test("Invalid provider rejected", () => {

    assert.throws(() =>

        loadTelemetryConfig({

            ...baseEnvironment,

            TELEMETRY_PRIMARY_PROVIDER: "unknown",

        })

    );

});


test("Disabled primary provider rejected", () => {

    assert.throws(() =>

        loadTelemetryConfig({

            ...baseEnvironment,

            TELEMETRY_PRIMARY_PROVIDER: "adsblol",

        }),

        /Primary provider/

    );

});


test("Invalid boolean configuration rejected", () => {

    assert.throws(() =>

        loadTelemetryConfig({

            ...baseEnvironment,

            OPENSKY_ENABLED: "yes",

        })

    );

});


// =============================================
// CREDENTIAL VALIDATION
// =============================================

test("Missing OpenSky credentials rejected", () => {

    assert.throws(

        () => loadTelemetryConfig({}),

        /OAuth credentials/

    );

});


test("Disabled OpenSky requires no credentials", () => {

    const config = loadTelemetryConfig({

        TELEMETRY_PRIMARY_PROVIDER: "adsblol",

        OPENSKY_ENABLED: "false",

        ADSBLOL_ENABLED: "true",

    });

    assert.equal(
        config.providers.opensky.enabled,
        false
    );

    assert.equal(
        config.primaryProvider,
        "adsblol"
    );

});


test("ADSB.lol optional API key", () => {

    const config =
        loadTelemetryConfig(baseEnvironment);

    assert.equal(
        config.providers.adsblol.apiKey,
        undefined
    );

});


test("ADSB.lol configured API key", () => {

    const config = loadTelemetryConfig({

        ...baseEnvironment,

        ADSBLOL_API_KEY: "test-api-key",

    });

    assert.equal(
        config.providers.adsblol.apiKey,
        "test-api-key"
    );

});


test("Empty API key normalized", () => {

    const config = loadTelemetryConfig({

        ...baseEnvironment,

        ADSBLOL_API_KEY: "   ",

    });

    assert.equal(
        config.providers.adsblol.apiKey,
        undefined
    );

});


// =============================================
// FAILOVER CONFIGURATION
// =============================================

test("Valid failover configuration", () => {

    const config = loadTelemetryConfig({

        ...baseEnvironment,

        TELEMETRY_MODE: "failover",

        TELEMETRY_FALLBACK_PROVIDER: "adsblol",

        ADSBLOL_ENABLED: "true",

    });

    assert.equal(config.mode, "failover");

    assert.equal(
        config.fallbackProvider,
        "adsblol"
    );

});


test("Missing fallback rejected", () => {

    assert.throws(() =>

        loadTelemetryConfig({

            ...baseEnvironment,

            TELEMETRY_MODE: "failover",

        }),

        /requires a fallback provider/

    );

});


test("Disabled fallback rejected", () => {

    assert.throws(() =>

        loadTelemetryConfig({

            ...baseEnvironment,

            TELEMETRY_MODE: "failover",

            TELEMETRY_FALLBACK_PROVIDER: "adsblol",

        }),

        /Fallback provider/

    );

});


test("Duplicate providers rejected", () => {

    assert.throws(() =>

        loadTelemetryConfig({

            ...baseEnvironment,

            TELEMETRY_MODE: "failover",

            TELEMETRY_FALLBACK_PROVIDER: "opensky",

        }),

        /must be different/

    );

});


// =============================================
// HYBRID CONFIGURATION
// =============================================

test("Valid hybrid configuration", () => {

    const config = loadTelemetryConfig({

        ...baseEnvironment,

        TELEMETRY_MODE: "hybrid",

        ADSBLOL_ENABLED: "true",

    });

    assert.equal(config.mode, "hybrid");

});


test("Hybrid mode requires multiple providers", () => {

    assert.throws(() =>

        loadTelemetryConfig({

            ...baseEnvironment,

            TELEMETRY_MODE: "hybrid",

        }),

        /requires both providers/

    );

});


// =============================================
// REQUEST BUDGET CONFIGURATION
// =============================================

test("Default provider budgets", () => {

    const config =
        loadTelemetryConfig(baseEnvironment);

    assert.equal(
        config.providers.opensky.dailyRequestBudget,
        4000
    );

    assert.equal(
        config.providers.adsblol.dailyRequestBudget,
        500
    );

});


test("Invalid request budgets rejected", () => {

    for (const value of [
        "0",
        "-1",
        "abc",
        "10.5",
    ]) {

        assert.throws(() =>

            loadTelemetryConfig({

                ...baseEnvironment,

                ADSBLOL_DAILY_REQUEST_BUDGET: value,

            })

        );

    }

});


test("OpenSky request cost exceeds budget", () => {

    assert.throws(() =>

        loadTelemetryConfig({

            ...baseEnvironment,

            OPENSKY_DAILY_CREDIT_BUDGET: "2",

            OPENSKY_GLOBAL_REQUEST_COST: "4",

        }),

        /exceeds its daily credit budget/

    );

});


test("Invalid request timeout rejected", () => {

    assert.throws(() =>

        loadTelemetryConfig({

            ...baseEnvironment,

            OPENSKY_REQUEST_TIMEOUT_MS: "0",

        })

    );

});


// =============================================
// INDEPENDENT CONFIGURATION OBJECTS
// =============================================

test("Independent configuration loads", () => {

    const first =
        loadTelemetryConfig(baseEnvironment);

    const second =
        loadTelemetryConfig(baseEnvironment);

    assert.notEqual(first, second);

    assert.notEqual(
        first.providers,
        second.providers
    );

    assert.deepEqual(first, second);

});


// =============================================
// FINAL REPORT
// =============================================

console.log(
    `\nAll ${passedTests} telemetry configuration tests passed.`
);