import {
    connection,
    NextResponse,
} from "next/server";

import {
    getFlightCacheStats,
} from "@/server/services/flight-cache";

export async function GET() {

    // Ensure request-time execution
    await connection();

    try {
        // Retrieve current snapshot statistics
        const stats = await getFlightCacheStats();

        if (stats === null) {
            return NextResponse.json(
                {
                    success: false,
                    error: "No flight snapshot available",
                },
                {
                    status: 503,
                    headers: {
                        "Cache-Control": "no-store",
                    },
                }
            );
        }

        // Return snapshot statistics
        return NextResponse.json(
            {
                success: true,
                ...stats,
            },
            {
                status: 200,
                headers: {
                    "Cache-Control": "no-store",
                },
            }
        );

    } catch (error) {
        console.error("Statistics API error:", error);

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