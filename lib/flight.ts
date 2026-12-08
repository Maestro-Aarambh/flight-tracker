
import { z } from "zod";

/**
 * Normalized representation of an aircraft.
 *
 * This is our internal data contract.
 * Other parts of the application should use this structure,
 * not OpenSky's positional array format.
 */
export const FlightSchema = z.object({
    // Aircraft identifier (ICAO 24-bit address)
    icao24: z.string(),

    // Flight callsign and origin
    callsign: z.string().nullable(),
    originCountry: z.string(),

    // Position
    longitude: z.number().min(-180).max(180),
    latitude: z.number().min(-90).max(90),

    // Aircraft movement
    baroAltitudeMeters: z.number().nullable(),
    geoAltitudeMeters: z.number().nullable(),
    velocityMps: z.number().nonnegative().nullable(),
    trueTrackDegrees: z.number().min(0).max(360).nullable(),
    verticalRateMps: z.number().nullable(),

    // Flight status
    onGround: z.boolean(),

    // Additional OpenSky metadata
    timePosition: z.number().nullable(),
    lastContact: z.number(),
    sensors: z.array(z.number()).nullable(),
    squawk: z.string().nullable(),
    spi: z.boolean(),
    positionSource: z.number(),

    // Timestamp of the API snapshot
    snapshotTime: z.number(),
});

// Infer the TypeScript type directly from the Zod schema
export type Flight = z.infer<typeof FlightSchema>;

/**
 * Represents the normalized collection returned by our parser.
 */
export interface FlightSnapshot {
    snapshotTime: number;
    flights: Flight[];
}
