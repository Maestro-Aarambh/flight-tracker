export const EARTH_RADIUS = 5;

export const EARTH_REAL_RADIUS_METERS = 6_371_000;

export function degreesToRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
}

export function latLonToCartesian(
    latitude: number,
    longitude: number,
    altitudeMeters: number = 0
): [number, number, number] {

    const lat = degreesToRadians(latitude);
    const lon = degreesToRadians(longitude);

    const radius =
        EARTH_RADIUS *
        (1 + altitudeMeters / EARTH_REAL_RADIUS_METERS);

    const x = radius * Math.cos(lat) * Math.sin(lon);

    const y = radius * Math.sin(lat);

    const z = radius * Math.cos(lat) * Math.cos(lon);

    return [x, y, z];
}