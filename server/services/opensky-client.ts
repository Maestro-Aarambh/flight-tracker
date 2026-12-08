

import type { OpenSkyResponse } from "@/lib/opensky-parser";

// Geographic bounding box
interface BoundingBox {
  lamin: number;
  lomin: number;
  lamax: number;
  lomax: number;
}

// Default region: Northern India
const DEFAULT_BOUNDS: BoundingBox = {
  lamin: 26,
  lomin: 78,
  lamax: 31,
  lomax: 84,
};

const OPENSKY_BASE_URL =
  "https://opensky-network.org/api/states/all";

const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Fetches raw aircraft state vectors from OpenSky.
 */
export async function fetchOpenSkyStates(
  bounds: BoundingBox = DEFAULT_BOUNDS
): Promise<OpenSkyResponse> {
  const params = new URLSearchParams({
    lamin: String(bounds.lamin),
    lomin: String(bounds.lomin),
    lamax: String(bounds.lamax),
    lomax: String(bounds.lomax),
  });

  const url = `${OPENSKY_BASE_URL}?${params.toString()}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `OpenSky API error: ${response.status} ${response.statusText}`
    );
  }

  const data: unknown = await response.json();

  return validateOpenSkyResponse(data);
}

/**
 * Performs basic validation of the top-level API response.
 */
function validateOpenSkyResponse(
  data: unknown
): OpenSkyResponse {
  if (
    typeof data !== "object" ||
    data === null ||
    !("time" in data) ||
    !("states" in data)
  ) {
    throw new Error("Invalid OpenSky response structure");
  }

  if (
    typeof data.time !== "number" ||
    !Number.isFinite(data.time)
  ) {
    throw new Error("Invalid OpenSky snapshot timestamp");
  }

  if (data.states !== null && !Array.isArray(data.states)) {
    throw new Error("Invalid OpenSky states collection");
  }

  return data as OpenSkyResponse;
}
