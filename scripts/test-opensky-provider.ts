import assert from "node:assert/strict";

import {
    OpenSkyProvider,
    validateOpenSkyBounds,
    toOpenSkyBounds,
} from "../lib/telemetry/providers/opensky-provider";

import {
    OpenSkyApiError,
} from "../server/services/opensky-client";

import {
    TelemetryProviderError,
} from "../lib/telemetry/errors";

import type {
    OpenSkyResponse,
} from "../lib/opensky-parser";


// DETERMINISTIC TEST CONFIGURATION

const CONFIG = {
    requestTimeoutMs: 30_000,
};

const SNAPSHOT_TIME = 1_800_000_000;

const RECEIVED_AT_MS =
    (SNAPSHOT_TIME + 2) * 1000;


// MATHEMATICAL AIRCRAFT FIXTURE

function createStateVector(): unknown[] {

    return [

        "80162f",                // ICAO24

        "TEST001  ",             // Callsign

        "India",                 // Origin

        SNAPSHOT_TIME - 3,       // Position time

        SNAPSHOT_TIME - 1,       // Last contact

        81.2,                    // Longitude

        26.5,                    // Latitude

        10_000,                  // Barometric altitude

        false,                   // On ground

        250,                     // Velocity m/s

        90,                      // True track

        2.5,                     // Vertical rate m/s

        [101, 102],              // Sensors

        10_200,                  // Geometric altitude

        "1234",                  // Squawk

        false,                   // SPI

        0,                       // Position source

    ];
}


function createResponse(): OpenSkyResponse {

    return {

        time: SNAPSHOT_TIME,

        states: [
            createStateVector(),
        ],

    };
}


// TEST RUNNER

let passedTests = 0;

async function test(
    name: string,
    run: () => void | Promise<void>
): Promise<void> {

    await run();

    passedTests++;

    console.log(`PASS: ${name}`);
}


// ERROR ASSERTION UTILITY

function hasErrorCode(
    code: TelemetryProviderError["code"]
) {

    return (error: unknown): boolean =>

        error instanceof TelemetryProviderError &&

        error.provider === "opensky" &&

        error.code === code;
}


// MAIN TEST SUITE

async function main(): Promise<void> {


    // TEST 1

    await test("Provider identity and capabilities", () => {

        const provider = new OpenSkyProvider(
            CONFIG,
            async () => createResponse()
        );

        assert.equal(provider.id, "opensky");

        assert.equal(
            provider.capabilities.supportsGlobalSnapshot,
            true
        );

        assert.equal(
            provider.capabilities.supportsRegionalSnapshot,
            true
        );

        assert.equal(
            provider.capabilities.supportsAircraftLookup,
            false
        );
    });


    // TEST 2

    await test("Global snapshot request", async () => {

        let calls = 0;

        const provider = new OpenSkyProvider(

            CONFIG,

            async (bounds, options) => {

                calls++;

                assert.equal(bounds, undefined);

                assert.equal(
                    options?.requestTimeoutMs,
                    30_000
                );

                return createResponse();
            },

            () => RECEIVED_AT_MS

        );

        const snapshot =
            await provider.fetchSnapshot();

        assert.equal(calls, 1);

        assert.equal(snapshot.provider, "opensky");

        assert.equal(snapshot.flights.length, 1);
    });


    // TEST 3

    await test("Regional bounding box conversion", async () => {

        const bounds = {

            minLatitude: 20,

            maxLatitude: 30,

            minLongitude: 70,

            maxLongitude: 90,

        };

        const expected = {

            lamin: 20,

            lomin: 70,

            lamax: 30,

            lomax: 90,

        };

        assert.deepEqual(
            toOpenSkyBounds(bounds),
            expected
        );

        const provider = new OpenSkyProvider(

            CONFIG,

            async receivedBounds => {

                assert.deepEqual(
                    receivedBounds,
                    expected
                );

                return createResponse();
            }

        );

        await provider.fetchSnapshot({ bounds });
    });


    // TEST 4

    await test("Invalid geographic bounds rejected", async () => {

        const validBounds = {

            minLatitude: 20,

            maxLatitude: 30,

            minLongitude: 70,

            maxLongitude: 90,

        };

        const invalidBounds = [

            {
                ...validBounds,
                minLatitude: -91,
            },

            {
                ...validBounds,
                maxLatitude: 91,
            },

            {
                ...validBounds,
                minLongitude: -181,
            },

            {
                ...validBounds,
                maxLongitude: 181,
            },

            {
                ...validBounds,
                minLatitude: 40,
            },

            {
                ...validBounds,
                minLongitude: 100,
            },

            {
                ...validBounds,
                maxLatitude: NaN,
            },

            {
                ...validBounds,
                maxLongitude: Infinity,
            },

        ];

        let fetchCalls = 0;

        const provider = new OpenSkyProvider(

            CONFIG,

            async () => {

                fetchCalls++;

                return createResponse();
            }

        );

        for (const bounds of invalidBounds) {

            assert.throws(

                () => validateOpenSkyBounds(bounds),

                hasErrorCode("INVALID_REQUEST")

            );

            await assert.rejects(

                provider.fetchSnapshot({ bounds }),

                hasErrorCode("INVALID_REQUEST")

            );
        }

        assert.equal(fetchCalls, 0);
    });


    // TEST 5

    await test("Cancellation signal forwarded", async () => {

        const controller =
            new AbortController();

        const provider = new OpenSkyProvider(

            CONFIG,

            async (_bounds, options) => {

                assert.equal(

                    options?.signal,

                    controller.signal

                );

                return createResponse();
            }

        );

        await provider.fetchSnapshot({

            signal: controller.signal,

        });
    });


    // TEST 6

    await test("Pre-cancelled request avoids network call", async () => {

        let fetchCalls = 0;

        const controller =
            new AbortController();

        controller.abort();

        const provider = new OpenSkyProvider(

            CONFIG,

            async () => {

                fetchCalls++;

                return createResponse();
            }

        );

        await assert.rejects(

            provider.fetchSnapshot({

                signal: controller.signal,

            }),

            hasErrorCode("REQUEST_CANCELLED")

        );

        assert.equal(fetchCalls, 0);
    });


    // TEST 7

    await test("Cancellation during response processing", async () => {

        const controller =
            new AbortController();

        const provider = new OpenSkyProvider(

            CONFIG,

            async () => {

                controller.abort();

                return createResponse();
            }

        );

        await assert.rejects(

            provider.fetchSnapshot({

                signal: controller.signal,

            }),

            hasErrorCode("REQUEST_CANCELLED")

        );
    });


    // TEST 8

    await test("Provider and observation timestamps preserved", async () => {

        const provider = new OpenSkyProvider(

            CONFIG,

            async () => createResponse(),

            () => RECEIVED_AT_MS

        );

        const snapshot =
            await provider.fetchSnapshot();

        const flight = snapshot.flights[0]!;

        assert.equal(
            snapshot.snapshotTime,
            SNAPSHOT_TIME
        );

        assert.equal(
            snapshot.receivedAt,
            SNAPSHOT_TIME + 2
        );

        assert.equal(
            flight.timePosition,
            SNAPSHOT_TIME - 3
        );

        assert.equal(
            flight.lastContact,
            SNAPSHOT_TIME - 1
        );

        assert.equal(
            flight.snapshotTime,
            SNAPSHOT_TIME
        );
    });


    // TEST 9

    await test("Normalized aircraft SI units preserved", async () => {

        const provider = new OpenSkyProvider(

            CONFIG,

            async () => createResponse()

        );

        const snapshot =
            await provider.fetchSnapshot();

        const flight = snapshot.flights[0]!;

        assert.equal(flight.icao24, "80162f");

        assert.equal(flight.callsign, "TEST001");

        assert.equal(flight.latitude, 26.5);

        assert.equal(flight.longitude, 81.2);

        assert.equal(flight.velocityMps, 250);

        assert.equal(flight.baroAltitudeMeters, 10_000);

        assert.equal(flight.geoAltitudeMeters, 10_200);

        assert.equal(flight.verticalRateMps, 2.5);

        assert.equal(flight.trueTrackDegrees, 90);

        assert.deepEqual(flight.sensors, [101, 102]);
    });


    // TEST 10

    await test("Malformed aircraft entries skipped safely", async () => {

        const invalidPosition =
            createStateVector();

        invalidPosition[5] = null;

        const provider = new OpenSkyProvider(

            CONFIG,

            async () => ({

                time: SNAPSHOT_TIME,

                states: [

                    null,

                    123,

                    {},

                    [],

                    invalidPosition,

                    createStateVector(),

                ],

            })

        );

        const snapshot =
            await provider.fetchSnapshot();

        assert.equal(snapshot.flights.length, 1);
    });


    // TEST 11

    await test("Null states handled safely", async () => {

        const provider = new OpenSkyProvider(

            CONFIG,

            async () => ({

                time: SNAPSHOT_TIME,

                states: null,

            })

        );

        const snapshot =
            await provider.fetchSnapshot();

        assert.equal(snapshot.flights.length, 0);
    });


    // TEST 12

    await test("Invalid provider responses rejected", async () => {

        const invalidResponses = [

            null,

            {},

            {
                time: NaN,
                states: [],
            },

            {
                time: -1,
                states: [],
            },

            {
                time: SNAPSHOT_TIME,
                states: {},
            },

        ];

        for (const response of invalidResponses) {

            const provider = new OpenSkyProvider(

                CONFIG,

                async () =>
                    response as unknown as OpenSkyResponse

            );

            await assert.rejects(

                provider.fetchSnapshot(),

                hasErrorCode("INVALID_RESPONSE")

            );
        }
    });


    // TEST 13

    await test("OpenSky rate limit normalized", async () => {

        const provider = new OpenSkyProvider(

            CONFIG,

            async () => {

                throw new OpenSkyApiError(
                    429,
                    120
                );
            }

        );

        await assert.rejects(

            provider.fetchSnapshot(),

            (error: unknown) => {

                assert.ok(
                    error instanceof TelemetryProviderError
                );

                assert.equal(error.code, "RATE_LIMITED");

                assert.equal(error.statusCode, 429);

                assert.equal(error.retryAfterMs, 120_000);

                assert.equal(error.retryable, true);

                return true;
            }

        );
    });


    // TEST 14

    await test("HTTP failures normalized", async () => {

        const cases = [

            [401, "AUTHENTICATION_FAILED"],

            [403, "ACCESS_DENIED"],

            [408, "REQUEST_TIMEOUT"],

            [503, "PROVIDER_UNAVAILABLE"],

        ] as const;

        for (const [status, code] of cases) {

            const provider = new OpenSkyProvider(

                CONFIG,

                async () => {

                    throw new OpenSkyApiError(
                        status,
                        null
                    );
                }

            );

            await assert.rejects(

                provider.fetchSnapshot(),

                hasErrorCode(code)

            );
        }
    });


    // TEST 15

    await test("Standardized network errors preserved", async () => {

        const original = new TelemetryProviderError({

            provider: "opensky",

            code: "NETWORK_ERROR",

            message: "Network unavailable",

        });

        const provider = new OpenSkyProvider(

            CONFIG,

            async () => {
                throw original;
            }

        );

        await assert.rejects(

            provider.fetchSnapshot(),

            error => error === original

        );
    });


    // TEST 16

    await test("Timeout errors normalized", async () => {

        const provider = new OpenSkyProvider(

            CONFIG,

            async () => {

                const error =
                    new Error("Timed out");

                error.name = "TimeoutError";

                throw error;
            }

        );

        await assert.rejects(

            provider.fetchSnapshot(),

            hasErrorCode("REQUEST_TIMEOUT")

        );
    });


    // TEST 17

    await test("Unexpected errors normalized", async () => {

        const provider = new OpenSkyProvider(

            CONFIG,

            async () => {

                throw new Error(
                    "Unexpected test failure"
                );
            }

        );

        await assert.rejects(

            provider.fetchSnapshot(),

            hasErrorCode("UNKNOWN_ERROR")

        );
    });


    console.log(

        `\nAll ${passedTests} OpenSky provider tests passed.`

    );

}


void main().catch(error => {

    console.error(error);

    process.exitCode = 1;

});