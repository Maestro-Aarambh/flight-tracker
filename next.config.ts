import type { NextConfig } from "next";

const nextConfig: NextConfig = {

    // DOCKER PRODUCTION OUTPUT

    output: "standalone",


    // DISABLE NEXT.JS TELEMETRY INDICATOR IN DEVELOPMENT

    devIndicators: false,


    // EXISTING NEXT.JS CONFIGURATION

    experimental: {
        agentFeedback: true,
    },

    cacheComponents: true,

    partialPrefetching: true,


    // EXISTING TAILWIND TURBOPACK CONFIGURATION

    turbopack: {

        rules: {

            "*.css": {

                loaders: [
                    "@tailwindcss/turbopack",
                ],

                as: "*.css",

            },

        },

    },

};

export default nextConfig;