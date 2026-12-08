"use client";

import { useEffect, useState } from "react";
import { z } from "zod";

import { FlightSchema, type Flight } from "@/lib/flight";

const POLL_INTERVAL_MS = 10_000;

const FlightResponseSchema = z.object({
    success: z.literal(true),
    snapshotTime: z.number(),
    count: z.number(),
    flights: z.array(FlightSchema),
});

export interface FlightQuery {
    longitude: number;
    latitude: number;
    widthKm: number;
    heightKm: number;
}

export function useFlights(query: FlightQuery) {
    const [flights, setFlights] = useState<Flight[]>([]);
    const [snapshotTime, setSnapshotTime] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const { longitude, latitude, widthKm, heightKm } = query;

    useEffect(() => {
        const controller = new AbortController();

        let timer: ReturnType<typeof setTimeout> | undefined;

        async function fetchFlights() {
            try {
                const params = new URLSearchParams({
                    longitude: String(longitude),
                    latitude: String(latitude),
                    widthKm: String(widthKm),
                    heightKm: String(heightKm),
                });

                const response = await fetch(
                    `/api/flights?${params.toString()}`,
                    {
                        signal: controller.signal,
                        cache: "no-store",
                    }
                );

                if (!response.ok) {
                    throw new Error(
                        `Flight API returned ${response.status}`
                    );
                }

                const data = FlightResponseSchema.parse(
                    await response.json()
                );

                if (controller.signal.aborted) return;

                setFlights(data.flights);
                setSnapshotTime(data.snapshotTime);
                setError(null);

            } catch (error) {
                if (controller.signal.aborted) return;

                setError(
                    error instanceof Error
                        ? error.message
                        : "Failed to fetch aircraft"
                );

            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);

                    timer = setTimeout(
                        fetchFlights,
                        POLL_INTERVAL_MS
                    );
                }
            }
        }

        setLoading(true);

        void fetchFlights();

        return () => {
            controller.abort();

            if (timer !== undefined) {
                clearTimeout(timer);
            }
        };

    }, [longitude, latitude, widthKm, heightKm]);

    return {
        flights,
        snapshotTime,
        loading,
        error,
    };
}