import {

    test,

    expect,

    type Page,

    type TestInfo,

} from "@playwright/test";

import {

    installPerformanceCollector,

    readPerformanceSamples,

    resetPerformanceSamples,

    waitForPerformanceSamples,

    summarizePerformance,

} from "./helpers/performance-collector";


// ==========================================
// BENCHMARK CONFIGURATION
// ==========================================

const WARMUP_REPORTS = 3;

const BENCHMARK_REPORTS = 6;


// ==========================================
// OPEN APPLICATION
// ==========================================

async function openApplication(page: Page) {

    await installPerformanceCollector(page);

    await page.goto("/", {
        waitUntil: "domcontentloaded",
    });

    await expect(
        page.locator("canvas")
    ).toBeVisible();

    await expect(
        page.getByText("Live snapshot", {
            exact: true,
        }).filter({ visible: true })
    ).toBeVisible();

    await waitForPerformanceSamples(
        page,
        WARMUP_REPORTS
    );

    // Confirm aircraft rendering has actually started.

    await page.waitForFunction(() => {

        const target = window as typeof window & {

            __airspacePerformanceSamples?: {

                metrics: Record<string, unknown>;

            }[];

        };

        const samples =
            target.__airspacePerformanceSamples ?? [];

        const latest =
            samples[samples.length - 1];

        return latest !== undefined &&

            Number(
                latest.metrics.renderedAircraftCount
            ) > 0;

    }, undefined, {
        timeout: 60_000,
    });

}


// ==========================================
// COLLECT CLEAN BENCHMARK INTERVALS
// ==========================================

async function beginMeasurement(page: Page) {

    await resetPerformanceSamples(page);

    // Discard the first reporting interval because
    // it may contain samples from before the reset.

    await waitForPerformanceSamples(page, 1);

    await resetPerformanceSamples(page);

}


// ==========================================
// SAVE BENCHMARK RESULTS
// ==========================================

async function saveBenchmark(

    page: Page,

    testInfo: TestInfo,

    scenario: string,

) {

    const samples =
        await readPerformanceSamples(page);

    const summary =
        summarizePerformance(samples);

    const report = {

        scenario,

        recordedAt:
            new Date().toISOString(),

        viewport:
            page.viewportSize(),

        summary,

        samples,

    };

    console.log(`\nBENCHMARK: ${scenario}`);

    console.table(summary);


    await testInfo.attach(

        `${scenario}-benchmark.json`,

        {

            body: JSON.stringify(
                report,
                null,
                2
            ),

            contentType: "application/json",

        }

    );


    expect(summary.sampleCount)
        .toBeGreaterThanOrEqual(
            BENCHMARK_REPORTS
        );

    expect(summary.totalFrames)
        .toBeGreaterThan(0);

    expect(
        summary.averageRenderedAircraft ?? 0
    ).toBeGreaterThan(0);

    expect(summary.accountingFailures)
        .toBe(0);

}


// ==========================================
// SET EXACT CAMERA DISTANCE
// ==========================================

async function setCameraDistance(

    page: Page,

    distance: number,

) {

    await page.getByRole("button", {

        name: "Show precision controls",

        exact: true,

    }).click();


    const input = page.getByRole("spinbutton", {

        name: "Exact camera distance",

    });


    await input.fill(distance.toString());


    await page.getByRole("button", {

        name: "Apply",

        exact: true,

    }).click();


    await page.getByRole("button", {

        name: "Hide precision controls",

        exact: true,

    }).click();


    // Wait for the profiler to report the requested
    // camera distance rather than assuming the
    // transition has already completed.

    await page.waitForFunction(

        expected => {

            const target = window as typeof window & {

                __airspacePerformanceSamples?: {

                    metrics: Record<string, unknown>;

                }[];

            };

            const samples =
                target.__airspacePerformanceSamples ?? [];

            const latest =
                samples[samples.length - 1];

            if (!latest) {
                return false;
            }

            const actual = Number(
                latest.metrics.cameraDistance
            );

            return Math.abs(
                actual - expected
            ) < 0.05;

        },

        distance,

        {
            timeout: 30_000,
        }

    );

}


// ==========================================
// TEST 1 — GLOBAL VIEW
// ==========================================

test("Benchmark global view", async ({

    page,

}, testInfo) => {

    await openApplication(page);

    await setCameraDistance(page, 22);

    await beginMeasurement(page);

    await waitForPerformanceSamples(

        page,

        BENCHMARK_REPORTS,

    );

    await saveBenchmark(

        page,

        testInfo,

        "global-view",

    );

});


// ==========================================
// TEST 2 — EUROPEAN AIRSPACE
// ==========================================

test("Benchmark European airspace", async ({

    page,

}, testInfo) => {

    await openApplication(page);

    // The existing GlobeCanvas starts at:
    // latitude 50, longitude 10.

    await setCameraDistance(page, 10);

    await beginMeasurement(page);

    await waitForPerformanceSamples(

        page,

        BENCHMARK_REPORTS,

    );

    await saveBenchmark(

        page,

        testInfo,

        "european-airspace",

    );

});


// ==========================================
// TEST 3 — CLOSE-UP VIEW
// ==========================================

test("Benchmark close-up rendering", async ({

    page,

}, testInfo) => {

    await openApplication(page);

    await setCameraDistance(page, 6);

    await beginMeasurement(page);

    await waitForPerformanceSamples(

        page,

        BENCHMARK_REPORTS,

    );

    await saveBenchmark(

        page,

        testInfo,

        "close-up",

    );

});


// ==========================================
// TEST 4 — CAMERA MOVEMENT
// ==========================================

test("Benchmark continuous camera movement", async ({

    page,

}, testInfo) => {

    await openApplication(page);

    await setCameraDistance(page, 13.5);

    await beginMeasurement(page);

    const canvas =
        page.locator("canvas");

    const bounds =
        await canvas.boundingBox();

    if (!bounds) {

        throw new Error(
            "Unable to resolve globe canvas"
        );

    }

    const centerX =
        bounds.x + bounds.width / 2;

    const centerY =
        bounds.y + bounds.height / 2;

    const deadline =
        Date.now() + 32_000;

    let direction = 1;

    while (Date.now() < deadline) {

        await page.mouse.move(
            centerX,
            centerY
        );

        await page.mouse.down();

        await page.mouse.move(

            centerX + direction * 180,

            centerY + 60,

            {
                steps: 20,
            }

        );

        await page.mouse.up();

        await page.mouse.move(
            centerX,
            centerY
        );

        await page.mouse.wheel(

            0,

            direction * 160,

        );

        await page.waitForTimeout(500);

        direction *= -1;

    }


    const samples =
        await readPerformanceSamples(page);

    // Do not silently replace missing movement
    // measurements with stationary measurements.

    expect(samples.length)
        .toBeGreaterThanOrEqual(
            BENCHMARK_REPORTS
        );


    await saveBenchmark(

        page,

        testInfo,

        "camera-movement",

    );

});