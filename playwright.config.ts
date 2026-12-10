import {
    defineConfig,
    devices,
} from "@playwright/test";

export default defineConfig({

    testDir: "./tests",

    fullyParallel: false,

    workers: 1,

    retries: 0,

    timeout: 180_000,

    expect: {
        timeout: 15_000,
    },

    reporter: [
        ["list"],
        [
            "html",
            {
                outputFolder: "playwright-report",
                open: "never",
            },
        ],
        [
            "json",
            {
                outputFile: "test-results/results.json",
            },
        ],
    ],

    outputDir: "test-results/artifacts",

    use: {

        baseURL:
            process.env.TEST_BASE_URL ??
            "http://localhost:3000",

        headless: false,

        screenshot: "only-on-failure",

        trace: "retain-on-failure",

        video: "off",

        actionTimeout: 15_000,

        navigationTimeout: 60_000,

    },

    projects: [

        {
            name: "chromium",

            use: {

                ...devices["Desktop Chrome"],

                viewport: {
                    width: 1920,
                    height: 1080,
                },

                launchOptions: {

                    args: [
                        "--disable-background-timer-throttling",
                        "--disable-renderer-backgrounding",
                        "--disable-backgrounding-occluded-windows",
                    ],

                },

            },

        },

    ],

});