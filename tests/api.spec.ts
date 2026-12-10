import {
    test,
    expect,
} from "@playwright/test";


// ==========================================
// REDIS AND API HEALTH
// ==========================================

test("API and Redis are healthy", async ({
    request,
}) => {

    const response = await request.get(
        "/api/health"
    );

    expect(response.status()).toBe(200);

    const data = await response.json();

    expect(data.status).toBe("healthy");

    expect(data.services.api.status).toBe("up");

    expect(data.services.redis.status).toBe("up");

    expect(
        data.services.redis.latencyMs
    ).toBeGreaterThanOrEqual(0);

    console.log("Health check:", data);

});


// ==========================================
// LIVE SNAPSHOT VALIDATION
// ==========================================

test("Live aircraft snapshot is available", async ({
    request,
}) => {

    const response = await request.get(
        "/api/stats"
    );

    expect(response.status()).toBe(200);

    const data = await response.json();

    expect(data.success).toBe(true);

    expect(
        data.aircraftCount
    ).toBeGreaterThan(0);

    expect(
        data.indexedAircraftCount
    ).toBe(data.aircraftCount);

    expect(
        data.snapshotAgeSeconds
    ).toBeGreaterThanOrEqual(0);

    expect(
        data.snapshotAgeSeconds
    ).toBeLessThan(180);

    expect(
        data.ttlSeconds
    ).toBeGreaterThan(0);

    console.log("Snapshot:", data);

});


// ==========================================
// GLOBAL AIRCRAFT SEARCH
// ==========================================

test("Global aircraft search returns valid results", async ({
    request,
}) => {

    const queries = [
        "AFR",
        "BAW",
        "DLH",
        "UAL",
        "IGO",
    ];

    let totalMatches = 0;

    for (const query of queries) {

        const response = await request.get(

            "/api/flights/search",

            {
                params: {
                    q: query,
                },
            }

        );

        expect(response.status()).toBe(200);

        const data = await response.json();

        expect(data.success).toBe(true);

        expect(Array.isArray(data.flights)).toBe(true);

        expect(data.count).toBe(data.flights.length);

        totalMatches += data.flights.length;

        for (const flight of data.flights) {

            expect(typeof flight.icao24).toBe("string");

            expect(flight.icao24).toMatch(
                /^[a-f0-9]{6}$/i
            );

            expect(flight.latitude)
                .toBeGreaterThanOrEqual(-90);

            expect(flight.latitude)
                .toBeLessThanOrEqual(90);

            expect(flight.longitude)
                .toBeGreaterThanOrEqual(-180);

            expect(flight.longitude)
                .toBeLessThanOrEqual(180);

            const matches =

                flight.callsign
                    ?.replace(/\s+/g, "")
                    .toUpperCase()
                    .includes(query) ||

                flight.icao24
                    .toUpperCase()
                    .includes(query);

            expect(matches).toBeTruthy();

        }

        console.log(
            `${query}: ${data.count} matches`
        );

    }

    expect(totalMatches).toBeGreaterThan(0);

});