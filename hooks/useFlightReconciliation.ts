"use client";

import {
    useLayoutEffect,
    useRef,
} from "react";

import type { Flight } from "@/lib/flight";

import {
    reconcileFlightSnapshot,
    type ReconciledAircraft,
} from "@/lib/flight-reconciliation";


// RECONCILIATION HOOK

export function useFlightReconciliation(
    flights: readonly Flight[]
) {

    // Persistent aircraft state

    const aircraftMapRef = useRef<
        Map<string, ReconciledAircraft>
    >(new Map());


    // Reconcile whenever incoming telemetry changes

    useLayoutEffect(() => {

        const currentTimeSeconds =
            Date.now() / 1000;


        aircraftMapRef.current =
            reconcileFlightSnapshot(

                aircraftMapRef.current,

                flights,

                currentTimeSeconds

            );

    }, [flights]);


    return aircraftMapRef;
}