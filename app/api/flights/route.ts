import {
    connection,
    NextRequest,
    NextResponse,
} from "next/server";

import { FlightQuerySchema } from "@/server/schemas/flight-query";
import { getFlightsInArea } from "@/server/services/flight-cache";

export async function GET(request: NextRequest) {

    // Ensure request-time execution
    await connection();

    try {
        const params = request.nextUrl.searchParams;

        const rawQuery = {
            longitude: params.get("longitude"),
            latitude: params.get("latitude"),
            widthKm: params.get("widthKm"),
            heightKm: params.get("heightKm"),
        };

        // Check missing query parameters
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

        // Validate geographic parameters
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

        // Retrieve aircraft from Redis
        const snapshot = await getFlightsInArea(
            validation.data
        );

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

        // Return aircraft data
        return NextResponse.json(
            {
                success: true,
                snapshotTime: snapshot.snapshotTime,
                count: snapshot.flights.length,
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
        console.error("Flight API error:", error);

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