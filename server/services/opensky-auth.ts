import { z } from "zod";


// CONFIGURATION

const TOKEN_URL =
    "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token";

const REFRESH_MARGIN_MS = 60_000;

const REQUEST_TIMEOUT_MS = 15_000;


// TOKEN RESPONSE SCHEMA

const TokenResponseSchema = z.object({

    access_token: z.string().min(1),

    expires_in: z.number().positive(),

    token_type: z.string().optional(),

});


// TOKEN CACHE

let accessToken: string | null = null;

let expiresAt = 0;

let pendingTokenRequest: Promise<string> | null = null;


// REQUEST NEW ACCESS TOKEN

async function requestAccessToken(): Promise<string> {

    const clientId =
        process.env.OPENSKY_CLIENT_ID;

    const clientSecret =
        process.env.OPENSKY_CLIENT_SECRET;


    // VALIDATE CREDENTIALS

    if (!clientId || !clientSecret) {

        throw new Error(
            "OpenSky OAuth2 credentials are missing"
        );

    }


    // PREPARE OAUTH2 REQUEST

    const body = new URLSearchParams({

        grant_type: "client_credentials",

        client_id: clientId,

        client_secret: clientSecret,

    });

    const requestedAt = Date.now();


    // REQUEST ACCESS TOKEN

    const response = await fetch(TOKEN_URL, {

        method: "POST",

        headers: {
            "Content-Type":
                "application/x-www-form-urlencoded",
        },

        body,

        cache: "no-store",

        signal: AbortSignal.timeout(
            REQUEST_TIMEOUT_MS
        ),

    });


    if (!response.ok) {

        throw new Error(
            `OpenSky authentication failed: ${response.status}`
        );

    }


    // VALIDATE TOKEN RESPONSE

    const data = TokenResponseSchema.parse(
        await response.json()
    );


    // CACHE TOKEN

    accessToken = data.access_token;

    expiresAt =
        requestedAt +
        data.expires_in * 1000;


    console.log(
        `OpenSky access token obtained. Expires in ${data.expires_in} seconds.`
    );


    return accessToken;

}


// GET VALID ACCESS TOKEN

export async function getOpenSkyAccessToken():
    Promise<string> {

    const currentTime = Date.now();


    // REUSE EXISTING TOKEN

    if (
        accessToken !== null &&
        currentTime < expiresAt - REFRESH_MARGIN_MS
    ) {

        return accessToken;

    }


    // AVOID CONCURRENT TOKEN REQUESTS

    if (!pendingTokenRequest) {

        pendingTokenRequest =
            requestAccessToken().finally(() => {

                pendingTokenRequest = null;

            });

    }


    return pendingTokenRequest;

}


// INVALIDATE EXPIRED OR REJECTED TOKEN

export function invalidateOpenSkyAccessToken(
    rejectedToken: string
): void {

    if (accessToken === rejectedToken) {

        accessToken = null;

        expiresAt = 0;

    }

}