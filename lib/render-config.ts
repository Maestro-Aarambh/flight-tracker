export const RENDER_CONFIG = {

    aircraft: {
        maxInstances: 10_000,

        minPixelSize: 4,
        maxPixelSize: 24,

        minScale: 0.000005,
        maxScale: 0.5,

        minDisplayAltitudeMeters: 200,

        color: "#164e9b",
        selectedColor: "#d97706",
    },

    camera: {
        minDistance: 5.02,
        maxDistance: 22,

        dampingFactor: 0.15,

        minRotateSpeed: 0.0015,
        maxRotateSpeed: 0.65,

        rotationExponent: 1.2,

        zoomSpeed: 0.5,

        near: 0.01,
        far: 1000,

        minNear: 0.00001,
        maxNear: 0.05,

        nearAltitudeFactor: 0.01,

        farPadding: 2,

        fov: 45,
    },

    scene: {
        backgroundColor: "#171717",
    },

    reconciliation: {
        correctionDurationSeconds: 2,
    },

} as const;