import {
    connection,
    NextRequest,
    NextResponse,
} from "next/server";

import { searchFlights } from "@/server/services/flight-cache";


export async function GET(request: NextRequest) {

    await connection();

    try {

        const params = request.nextUrl.searchParams;

        const query = (
            params.get("q") ?? ""
        )
            .trim()
            .toUpperCase()
            .replace(/\s+/g, "");

        // Validate search input.

        if (!/^[A-Z0-9]{2,16}$/.test(query)) {

            return NextResponse.json(
                {
                    success: false,
                    error: "Enter a valid callsign or ICAO24",
                },
                { status: 400 }
            );

        }

        // Search the existing Redis snapshot.

        const result = await searchFlights(query, 12);

        if (result === null) {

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

        return NextResponse.json(
            {

                success: true,

                query,

                snapshotTime: result.snapshotTime,

                count: result.flights.length,

                flights: result.flights,

            },
            {
                headers: {
                    "Cache-Control": "no-store",
                },
            }
        );

    } catch (error) {

        console.error(
            "[Flight Search] Search failed:",
            error
        );

        return NextResponse.json(
            {
                success: false,
                error: "Unable to search aircraft",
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