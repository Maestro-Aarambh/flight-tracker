export const RENDER_CONFIG = {

    aircraft: {
        maxInstances: 10_000,

        minPixelSize: 5,
        maxPixelSize: 28,

        minScale: 0.0025,
        maxScale: 0.5,

        minDisplayAltitudeMeters: 50_000,

        color: "#38d9ff",
    },

    camera: {
        minDistance: 5.4,
        maxDistance: 22,

        dampingFactor: 0.15,

        minRotateSpeed: 0.025,
        maxRotateSpeed: 0.65,

        rotationExponent: 1.2,

        zoomSpeed: 0.5,

        near: 0.01,
        far: 1000,

        fov: 45,
    },

    reconciliation: {
        correctionDurationSeconds: 2,
    },

} as const;