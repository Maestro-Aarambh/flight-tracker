import { z } from "zod";

export const FlightSchema = z.object({

    // Aircraft identity
    icao24: z.string(),
    callsign: z.string().nullable(),
    originCountry: z.string().nullable(),

    // Position
    longitude: z.number().min(-180).max(180),
    latitude: z.number().min(-90).max(90),

    // Movement
    baroAltitudeMeters: z.number().nullable(),
    geoAltitudeMeters: z.number().nullable(),
    velocityMps: z.number().nonnegative().nullable(),
    trueTrackDegrees: z.number().min(0).max(360).nullable(),
    verticalRateMps: z.number().nullable(),

    // Flight status
    onGround: z.boolean(),

    // Observation metadata
    timePosition: z.number().nullable(),
    lastContact: z.number().nullable(),
    sensors: z.array(z.number()).nullable(),
    squawk: z.string().nullable(),
    spi: z.boolean().nullable(),
    positionSource: z.number().nullable(),

    // Provider provenance
    provider: z.enum(["opensky", "adsblol"]).optional(),

    // Snapshot timestamp
    snapshotTime: z.number(),

});

export type Flight = z.infer<typeof FlightSchema>;

export interface FlightSnapshot {
    snapshotTime: number;
    flights: Flight[];
}