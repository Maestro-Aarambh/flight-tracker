import {
    connection,
    NextRequest,
    NextResponse,
} from "next/server";

import { FlightQuerySchema } from "@/server/schemas/flight-query";

import { getFlightsInArea } from "@/server/services/flight-cache";


export async function GET(request: NextRequest) {

    // Ensure request-time execution.

    await connection();

    try {

        const params = request.nextUrl.searchParams;


        // GEOGRAPHICAL PARAMETERS

        const rawQuery = {

            longitude: params.get("longitude"),

            latitude: params.get("latitude"),

            widthKm: params.get("widthKm"),

            heightKm: params.get("heightKm"),

        };


        // SELECTED AIRCRAFT

        const selectedAircraftId =
            params.get("selectedAircraftId")?.trim() || null;


        // VALIDATE REQUIRED PARAMETERS

        if (

            Object.values(rawQuery).some(

                (value) =>

                    value === null ||

                    value.trim() === ""

            )

        ) {

            return NextResponse.json(

                {
                    success: false,
                    error: "Missing required query parameters",
                },

                { status: 400 }

            );

        }


        // VALIDATE GEOGRAPHICAL PARAMETERS

        const validation =
            FlightQuerySchema.safeParse(rawQuery);

        if (!validation.success) {

            return NextResponse.json(

                {
                    success: false,
                    error: "Invalid geographic parameters",
                    details: validation.error.issues,
                },

                { status: 400 }

            );

        }


        // VALIDATE SELECTED AIRCRAFT IDENTIFIER

        if (

            selectedAircraftId &&

            !/^[0-9a-fA-F]{6}$/.test(selectedAircraftId)

        ) {

            return NextResponse.json(

                {

                    success: false,

                    error: "Invalid selected aircraft identifier",

                },

                { status: 400 }

            );

        }


        // RETRIEVE VIEWPORT AND SELECTED AIRCRAFT

        const snapshot = await getFlightsInArea(

            validation.data,

            selectedAircraftId

        );


        // HANDLE UNAVAILABLE SNAPSHOT

        if (snapshot === null) {

            return NextResponse.json(

                {

                    success: false,

                    error: "Flight snapshot unavailable",

                },

                {

                    status: 503,

                    headers: {
                        "Cache-Control": "no-store",
                    },

                }

            );

        }


        // CHECK WHETHER SELECTED AIRCRAFT WAS FOUND

        const selectedAircraftFound =

            selectedAircraftId !== null &&

            snapshot.flights.some(

                (flight) =>
                    flight.icao24 === selectedAircraftId

            );


        // RETURN AIRCRAFT DATA

        return NextResponse.json(

            {

                success: true,

                snapshotTime: snapshot.snapshotTime,

                count: snapshot.flights.length,

                selectedAircraftFound,

                flights: snapshot.flights,

            },

            {

                status: 200,

                headers: {
                    "Cache-Control": "no-store",
                },

            }

        );


    } catch (error) {

        console.error(
            "Flight API error:",
            error
        );

        return NextResponse.json(

            {

                success: false,

                error: "Internal server error",

            },

            {

                status: 500,

                headers: {
                    "Cache-Control": "no-store",
                },

            }

        );

    }

}