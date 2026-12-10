import { redis } from "../config/redis";
import { z } from "zod";

import {
    FlightSchema,
    type Flight,
    type FlightSnapshot,
} from "../../lib/flight";


// ==========================================
// CONSTANTS
// ==========================================

const zodAircraftIds = z.array(z.string());

const SNAPSHOT_TTL_SECONDS = 180;

const LATEST_SNAPSHOT_KEY = "flights:latest";


// ==========================================
// KEY GENERATION
// ==========================================

function getSnapshotKeys(snapshotId: string) {

    return {
        data: `flights:${snapshotId}:data`,
        geo: `flights:${snapshotId}:geo`,
    };

}


// ==========================================
// WRITE OPERATIONS
// ==========================================

export async function storeFlightSnapshot(
    snapshot: FlightSnapshot
): Promise<void> {

    const snapshotId = String(snapshot.snapshotTime);

    const keys = getSnapshotKeys(snapshotId);

    const transaction = redis.multi();

    transaction.del(keys.data, keys.geo);


    // STORE AIRCRAFT RECORDS

    for (const flight of snapshot.flights) {

        transaction.hset(
            keys.data,
            flight.icao24,
            JSON.stringify(flight)
        );


        // INDEX VALID GEOSPATIAL COORDINATES

        if (Math.abs(flight.latitude) <= 85.05112878) {

            transaction.geoadd(
                keys.geo,
                flight.longitude,
                flight.latitude,
                flight.icao24
            );

        }

    }


    // CONFIGURE SNAPSHOT EXPIRATION

    transaction.expire(
        keys.data,
        SNAPSHOT_TTL_SECONDS
    );

    transaction.expire(
        keys.geo,
        SNAPSHOT_TTL_SECONDS
    );


    // EXECUTE REDIS TRANSACTION

    const results = await transaction.exec();

    if (results === null) {

        throw new Error("Redis transaction aborted");

    }

    for (const [error] of results) {

        if (error) {

            throw error;

        }

    }


    // PUBLISH LATEST SNAPSHOT

    await redis.set(
        LATEST_SNAPSHOT_KEY,
        snapshotId,
        "EX",
        SNAPSHOT_TTL_SECONDS
    );


    console.log(
        `Stored snapshot ${snapshotId}: ` +
        `${snapshot.flights.length} aircraft`
    );

}


// ==========================================
// GEOGRAPHICAL SEARCH INTERFACE
// ==========================================

export interface FlightSearchArea {

    longitude: number;

    latitude: number;

    widthKm: number;

    heightKm: number;

}


// ==========================================
// GEOGRAPHICAL AIRCRAFT QUERY
// ==========================================

export async function getFlightsInArea(

    area: FlightSearchArea,

    selectedAircraftId: string | null = null

): Promise<FlightSnapshot | null> {


    // RETRIEVE CURRENT SNAPSHOT

    const snapshotId = await redis.get(
        LATEST_SNAPSHOT_KEY
    );

    if (snapshotId === null) {

        return null;

    }

    const keys = getSnapshotKeys(snapshotId);


    // GEOGRAPHICAL SEARCH

    const searchResults = await redis.geosearch(
        keys.geo,
        "FROMLONLAT",
        area.longitude,
        area.latitude,
        "BYBOX",
        area.widthKm,
        area.heightKm,
        "km"
    );


    // DEDUPLICATE AIRCRAFT IDENTIFIERS

    const aircraftIds = new Set(
        zodAircraftIds.parse(searchResults)
    );


    // INCLUDE SELECTED AIRCRAFT
    // REGARDLESS OF CURRENT VIEWPORT

    if (selectedAircraftId) {

        aircraftIds.add(selectedAircraftId);

    }


    // RETRIEVE AIRCRAFT RECORDS

    const flights: Flight[] = [];

    if (aircraftIds.size > 0) {

        const records = await redis.hmget(
            keys.data,
            ...aircraftIds
        );

        for (const record of records) {

            if (record === null) {

                continue;

            }

            try {

                const parsed = FlightSchema.safeParse(
                    JSON.parse(record)
                );

                if (parsed.success) {

                    flights.push(parsed.data);

                }

            } catch (error) {

                console.warn(
                    "[Flight Cache] Invalid aircraft record:",
                    error
                );

            }

        }

    }


    // VERIFY SNAPSHOT CONSISTENCY

    const currentSnapshotId = await redis.get(
        LATEST_SNAPSHOT_KEY
    );

    if (currentSnapshotId !== snapshotId) {

        return null;

    }


    // RETURN FLIGHT SNAPSHOT

    return {

        snapshotTime: Number(snapshotId),

        flights,

    };

}


// ==========================================
// STATISTICS OPERATIONS
// ==========================================

export async function getFlightCacheStats() {


    // RETRIEVE CURRENT SNAPSHOT

    const snapshotId = await redis.get(
        LATEST_SNAPSHOT_KEY
    );

    if (snapshotId === null) {

        return null;

    }

    const keys = getSnapshotKeys(snapshotId);


    // RETRIEVE CACHE STATISTICS

    const [
        aircraftCount,
        indexedAircraftCount,
        ttlSeconds,
    ] = await Promise.all([

        redis.hlen(keys.data),

        redis.zcard(keys.geo),

        redis.ttl(LATEST_SNAPSHOT_KEY),

    ]);


    // VERIFY SNAPSHOT CONSISTENCY

    const currentSnapshotId = await redis.get(
        LATEST_SNAPSHOT_KEY
    );

    if (
        currentSnapshotId !== snapshotId ||
        ttlSeconds <= 0
    ) {

        return null;

    }


    // CALCULATE SNAPSHOT AGE

    const snapshotTime = Number(snapshotId);

    const snapshotAgeSeconds = Math.max(
        0,
        Math.floor(Date.now() / 1000) - snapshotTime
    );


    // RETURN STATISTICS

    return {

        snapshotTime,

        snapshotAgeSeconds,

        aircraftCount,

        indexedAircraftCount,

        ttlSeconds,

    };

}


// ==========================================
// GLOBAL AIRCRAFT SEARCH
// ==========================================

export async function searchFlights(

    query: string,

    limit = 12

): Promise<FlightSnapshot | null> {


    // NORMALIZE SEARCH QUERY

    const normalizedQuery = query
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "");


    // VALIDATE SEARCH QUERY

    if (!/^[A-Z0-9]{2,16}$/.test(normalizedQuery)) {

        throw new Error("Invalid aircraft search query");

    }


    // LIMIT SEARCH RESULTS

    const safeLimit = Number.isFinite(limit)
        ? Math.max(1, Math.min(20, Math.floor(limit)))
        : 12;


    // RETRIEVE CURRENT SNAPSHOT

    const snapshotId = await redis.get(
        LATEST_SNAPSHOT_KEY
    );

    if (snapshotId === null) {

        return null;

    }

    const keys = getSnapshotKeys(snapshotId);


    // RETRIEVE GLOBAL AIRCRAFT RECORDS
    // INDEPENDENT OF THE GEOGRAPHICAL INDEX

    const records = await redis.hvals(keys.data);


    // SEARCH RESULT STRUCTURE

    const matches: {
        flight: Flight;
        score: number;
    }[] = [];


    // SEARCH AIRCRAFT

    for (const record of records) {

        try {

            const raw = JSON.parse(record);


            // NORMALIZE AIRCRAFT IDENTIFIERS

            const icao24 = String(raw.icao24 ?? "")
                .trim()
                .toUpperCase();

            const callsign = String(raw.callsign ?? "")
                .trim()
                .toUpperCase()
                .replace(/\s+/g, "");


            // SEARCH RELEVANCE SCORE

            let score = 0;


            // EXACT MATCH

            if (

                icao24 === normalizedQuery ||

                callsign === normalizedQuery

            ) {

                score = 100;

            }


            // CALLSIGN PREFIX MATCH

            else if (

                callsign.startsWith(normalizedQuery)

            ) {

                score = 80;

            }


            // ICAO24 PREFIX MATCH

            else if (

                icao24.startsWith(normalizedQuery)

            ) {

                score = 70;

            }


            // PARTIAL CALLSIGN MATCH

            else if (

                callsign.includes(normalizedQuery)

            ) {

                score = 50;

            }


            // PARTIAL ICAO24 MATCH

            else if (

                icao24.includes(normalizedQuery)

            ) {

                score = 30;

            }


            // IGNORE NONMATCHING AIRCRAFT

            if (score === 0) {

                continue;

            }


            // VALIDATE MATCHING FLIGHT RECORD

            const parsed = FlightSchema.safeParse(raw);

            if (!parsed.success) {

                continue;

            }


            // ADD SEARCH RESULT

            matches.push({

                flight: parsed.data,

                score,

            });


        } catch {

            // Ignore malformed cached records.

            continue;

        }

    }


    // ======================================
    // SORT SEARCH RESULTS
    // ======================================

    matches.sort((a, b) => {


        // HIGHER RELEVANCE FIRST

        if (a.score !== b.score) {

            return b.score - a.score;

        }


        // NEWER TELEMETRY FIRST

        const timeA =

            a.flight.timePosition ??

            a.flight.lastContact ??

            0;


        const timeB =

            b.flight.timePosition ??

            b.flight.lastContact ??

            0;


        return timeB - timeA;

    });


    // ======================================
    // VERIFY SNAPSHOT CONSISTENCY
    // ======================================

    const currentSnapshotId = await redis.get(
        LATEST_SNAPSHOT_KEY
    );

    if (currentSnapshotId !== snapshotId) {

        return null;

    }


    // ======================================
    // RETURN GLOBAL SEARCH RESULTS
    // ======================================

    return {

        snapshotTime: Number(snapshotId),

        flights: matches

            .slice(0, safeLimit)

            .map((match) => match.flight),

    };

}