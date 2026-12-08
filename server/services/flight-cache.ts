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

  for (const flight of snapshot.flights) {
    transaction.hset(
      keys.data,
      flight.icao24,
      JSON.stringify(flight)
    );

    if (Math.abs(flight.latitude) <= 85.05112878) {
      transaction.geoadd(
        keys.geo,
        flight.longitude,
        flight.latitude,
        flight.icao24
      );
    }
  }

  transaction.expire(
    keys.data,
    SNAPSHOT_TTL_SECONDS
  );

  transaction.expire(
    keys.geo,
    SNAPSHOT_TTL_SECONDS
  );

  const results = await transaction.exec();

  if (results === null) {
    throw new Error("Redis transaction aborted");
  }

  for (const [error] of results) {
    if (error) {
      throw error;
    }
  }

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
// READ OPERATIONS
// ==========================================

export interface FlightSearchArea {
  longitude: number;
  latitude: number;
  widthKm: number;
  heightKm: number;
}

export async function getFlightsInArea(
  area: FlightSearchArea
): Promise<FlightSnapshot | null> {
  const snapshotId = await redis.get(
    LATEST_SNAPSHOT_KEY
  );

  if (snapshotId === null) {
    return null;
  }

  const keys = getSnapshotKeys(snapshotId);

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

  const aircraftIds = zodAircraftIds.parse(
    searchResults
  );

  const flights: Flight[] = [];

  if (aircraftIds.length > 0) {
    const records = await redis.hmget(
      keys.data,
      ...aircraftIds
    );

    for (const record of records) {
      if (record === null) {
        continue;
      }

      const parsed = FlightSchema.safeParse(
        JSON.parse(record)
      );

      if (parsed.success) {
        flights.push(parsed.data);
      }
    }
  }

  const currentSnapshotId = await redis.get(
    LATEST_SNAPSHOT_KEY
  );

  if (currentSnapshotId !== snapshotId) {
    return null;
  }

  return {
    snapshotTime: Number(snapshotId),
    flights,
  };
}

// ==========================================
// STATISTICS OPERATIONS
// ==========================================

export async function getFlightCacheStats() {
  const snapshotId = await redis.get(
    LATEST_SNAPSHOT_KEY
  );

  if (snapshotId === null) {
    return null;
  }

  const keys = getSnapshotKeys(snapshotId);

  const [
    aircraftCount,
    indexedAircraftCount,
    ttlSeconds,
  ] = await Promise.all([
    redis.hlen(keys.data),
    redis.zcard(keys.geo),
    redis.ttl(LATEST_SNAPSHOT_KEY),
  ]);

  const currentSnapshotId = await redis.get(
    LATEST_SNAPSHOT_KEY
  );

  if (
    currentSnapshotId !== snapshotId ||
    ttlSeconds <= 0
  ) {
    return null;
  }

  const snapshotTime = Number(snapshotId);

  const snapshotAgeSeconds = Math.max(
    0,
    Math.floor(Date.now() / 1000) - snapshotTime
  );

  return {
    snapshotTime,
    snapshotAgeSeconds,
    aircraftCount,
    indexedAircraftCount,
    ttlSeconds,
  };
}