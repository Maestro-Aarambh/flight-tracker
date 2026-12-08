import { z } from "zod";

export const FlightQuerySchema = z.object({
  longitude: z.coerce
    .number()
    .min(-180)
    .max(180),

  latitude: z.coerce
    .number()
    .min(-85.05112878)
    .max(85.05112878),

  widthKm: z.coerce
    .number()
    .positive()
    .max(40_000),

  heightKm: z.coerce
    .number()
    .positive()
    .max(20_000),
});

export type FlightQuery = z.infer<
  typeof FlightQuerySchema
>;