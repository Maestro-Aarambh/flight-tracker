"use client";

import { useEffect, useState } from "react";

import { z } from "zod";

import {
    FlightSchema,
    type Flight,
} from "@/lib/flight";


// CONFIGURATION

const POLL_INTERVAL_MS = 10_000;


// RESPONSE SCHEMA

const FlightResponseSchema = z.object({

    success: z.literal(true),

    snapshotTime: z.number(),

    count: z.number(),

    selectedAircraftFound: z.boolean().optional(),

    flights: z.array(FlightSchema),

});


// QUERY INTERFACE

export interface FlightQuery {

    longitude: number;

    latitude: number;

    widthKm: number;

    heightKm: number;

}


// AIRCRAFT OBSERVATION TIMESTAMP

function getObservationTimestamp(
    flight: Flight
): number {

    return (

        flight.timePosition ??

        flight.lastContact ??

        -Infinity

    );

}


// MERGE SELECTED AIRCRAFT

function preserveSelectedAircraft(

    previousFlights: Flight[],

    incomingFlights: Flight[],

    selectedAircraftId: string | null

): Flight[] {


    // Normal viewport behaviour when nothing is selected.

    if (!selectedAircraftId) {

        return incomingFlights;

    }


    const previousSelectedFlight =
        previousFlights.find(

            (flight) =>
                flight.icao24 === selectedAircraftId

        );


    const incomingSelectedFlight =
        incomingFlights.find(

            (flight) =>
                flight.icao24 === selectedAircraftId

        );


    // No previous observation to preserve.

    if (!previousSelectedFlight) {

        return incomingFlights;

    }


    // Aircraft is temporarily absent from the latest snapshot.

    if (!incomingSelectedFlight) {

        return [

            ...incomingFlights,

            previousSelectedFlight,

        ];

    }


    // Prevent an older observation from replacing a newer one.

    const previousTimestamp =
        getObservationTimestamp(previousSelectedFlight);

    const incomingTimestamp =
        getObservationTimestamp(incomingSelectedFlight);


    if (incomingTimestamp < previousTimestamp) {

        return incomingFlights.map(

            (flight) =>

                flight.icao24 === selectedAircraftId

                    ? previousSelectedFlight

                    : flight

        );

    }


    return incomingFlights;

}


// MAIN FLIGHT HOOK

export function useFlights(

    query: FlightQuery,

    selectedAircraftId: string | null = null

) {


    const [flights, setFlights] =
        useState<Flight[]>([]);


    const [snapshotTime, setSnapshotTime] =
        useState<number | null>(null);


    const [loading, setLoading] =
        useState(true);


    const [error, setError] =
        useState<string | null>(null);


    const {

        longitude,

        latitude,

        widthKm,

        heightKm,

    } = query;


    useEffect(() => {

        const controller = new AbortController();

        let timer: ReturnType<typeof setTimeout> | undefined;


        // FETCH AIRCRAFT

        async function fetchFlights() {

            try {

                const params = new URLSearchParams({

                    longitude: String(longitude),

                    latitude: String(latitude),

                    widthKm: String(widthKm),

                    heightKm: String(heightKm),

                });


                // Track selected aircraft independently
                // of geographic filtering.

                if (selectedAircraftId) {

                    params.set(

                        "selectedAircraftId",

                        selectedAircraftId

                    );

                }


                const response = await fetch(

                    `/api/flights?${params.toString()}`,

                    {

                        signal: controller.signal,

                        cache: "no-store",

                    }

                );


                // HANDLE API ERRORS

                if (!response.ok) {

                    throw new Error(

                        `Flight API returned ${response.status}`

                    );

                }


                // VALIDATE RESPONSE

                const data = FlightResponseSchema.parse(

                    await response.json()

                );


                // IGNORE OUTDATED REQUESTS

                if (controller.signal.aborted) {

                    return;

                }


                // UPDATE AIRCRAFT WHILE RETAINING SELECTION

                setFlights((previousFlights) =>

                    preserveSelectedAircraft(

                        previousFlights,

                        data.flights,

                        selectedAircraftId

                    )

                );


                setSnapshotTime(data.snapshotTime);

                setError(null);


            } catch (error) {

                if (controller.signal.aborted) {

                    return;

                }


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


        // CLEANUP

        return () => {

            controller.abort();

            if (timer !== undefined) {

                clearTimeout(timer);

            }

        };


    }, [

        longitude,

        latitude,

        widthKm,

        heightKm,

        selectedAircraftId,

    ]);


    return {

        flights,

        snapshotTime,

        loading,

        error,

    };

}