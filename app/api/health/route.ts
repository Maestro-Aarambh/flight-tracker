import {
    connection,
    NextResponse,
} from "next/server";

import { redis } from "@/server/config/redis";

export async function GET() {

    // Ensure request-time execution
    await connection();

    const startTime = performance.now();

    try {
        // Check Redis connectivity
        const response = await redis.ping();

        const latencyMs = Number(
            (performance.now() - startTime).toFixed(2)
        );

        if (response !== "PONG") {
            throw new Error("Unexpected Redis response");
        }

        // Return healthy status
        return NextResponse.json(
            {
                status: "healthy",

                timestamp: new Date().toISOString(),

                services: {
                    api: {
                        status: "up",
                    },

                    redis: {
                        status: "up",
                        latencyMs,
                    },
                },
            },
            {
                status: 200,
                headers: {
                    "Cache-Control": "no-store",
                },
            }
        );

    } catch (error) {
        console.error("Health check failed:", error);

        return NextResponse.json(
            {
                status: "unhealthy",

                timestamp: new Date().toISOString(),

                services: {
                    api: {
                        status: "up",
                    },

                    redis: {
                        status: "down",
                    },
                },
            },
            {
                status: 503,
                headers: {
                    "Cache-Control": "no-store",
                },
            }
        );
    }
}