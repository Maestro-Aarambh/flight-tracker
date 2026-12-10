import type { Page } from "@playwright/test";


// ==========================================
// PERFORMANCE REPORT TYPES
// ==========================================

export interface PerformanceSample {

    timestamp: number;

    metrics: Record<
        string,
        string | number | boolean | null
    >;

}

export interface PerformanceSummary {

    sampleCount: number;

    totalFrames: number;

    averageFPS: number | null;

    averageFrameTimeMs: number | null;

    worstIntervalP95FrameTimeMs: number | null;

    maximumFrameTimeMs: number | null;

    averageAircraftCPUTimeMs: number | null;

    worstIntervalP95CPUTimeMs: number | null;

    averageRenderedAircraft: number | null;

    averageFetchedAircraft: number | null;

    averageDrawCalls: number | null;

    peakTriangles: number | null;

    peakTextures: number | null;

    peakGeometries: number | null;

    averagePredictionCacheHitPercentage:
        number | null;

    averageExactPredictionReduction:
        number | null;

    averageMatrixUploadReduction:
        number | null;

    accountingFailures: number;

}


// ==========================================
// INSTALL BROWSER COLLECTOR
// ==========================================

export async function installPerformanceCollector(
    page: Page
): Promise<void> {

    await page.addInitScript(() => {

        type BrowserSample = {

            timestamp: number;

            metrics: Record<
                string,
                string | number | boolean | null
            >;

        };

        const target = window as typeof window & {

            __airspacePerformanceSamples?:
                BrowserSample[];

        };

        target.__airspacePerformanceSamples = [];

        const originalTable =
            console.table.bind(console);


        console.table = function (
            data?: unknown,
            properties?: string[],
        ) {

            try {

                if (
                    data &&
                    typeof data === "object" &&
                    !Array.isArray(data)
                ) {

                    const report =
                        data as Record<string, unknown>;

                    const isPerformanceReport =

                        "averageFPS" in report &&

                        "p95FrameTimeMs" in report &&

                        "renderedAircraftCount" in report;


                    if (isPerformanceReport) {

                        const samples =
                            target.__airspacePerformanceSamples!;


                        samples.push({

                            timestamp: performance.now(),

                            metrics: JSON.parse(
                                JSON.stringify(report)
                            ),

                        });


                        // Bound retained diagnostic data.

                        if (samples.length > 1000) {
                            samples.shift();
                        }

                    }

                }

            } catch {

                // Diagnostics must never interrupt rendering.

            }

            originalTable(data, properties);

        };

    });

}


// ==========================================
// READ PERFORMANCE SAMPLES
// ==========================================

export async function readPerformanceSamples(
    page: Page
): Promise<PerformanceSample[]> {

    return page.evaluate(() => {

        const target = window as typeof window & {

            __airspacePerformanceSamples?:
                PerformanceSample[];

        };

        return target.__airspacePerformanceSamples ?? [];

    });

}


// ==========================================
// RESET PERFORMANCE SAMPLES
// ==========================================

export async function resetPerformanceSamples(
    page: Page
): Promise<void> {

    await page.evaluate(() => {

        const target = window as typeof window & {

            __airspacePerformanceSamples?:
                PerformanceSample[];

        };

        if (target.__airspacePerformanceSamples) {

            target.__airspacePerformanceSamples.length = 0;

        }

    });

}


// ==========================================
// WAIT FOR NEW PERFORMANCE REPORTS
// ==========================================

export async function waitForPerformanceSamples(

    page: Page,

    minimumSamples: number,

    timeout = 60_000,

): Promise<void> {

    await page.waitForFunction(

        minimum => {

            const target = window as typeof window & {

                __airspacePerformanceSamples?:
                    PerformanceSample[];

            };

            return (

                target.__airspacePerformanceSamples
                    ?.length ?? 0

            ) >= minimum;

        },

        minimumSamples,

        { timeout }

    );

}


// ==========================================
// METRIC CONVERSION
// ==========================================

function numericMetric(

    sample: PerformanceSample,

    key: string,

): number | null {

    const value = sample.metrics[key];

    if (typeof value === "number") {

        return Number.isFinite(value)
            ? value
            : null;

    }

    if (typeof value !== "string") {
        return null;
    }

    const normalized = value.trim();

    if (normalized === "") {
        return null;
    }

    const parsed = Number(
        normalized.replace(/%$/, "")
    );

    return Number.isFinite(parsed)
        ? parsed
        : null;

}


// ==========================================
// ROUND NUMERIC RESULT
// ==========================================

function round(value: number): number {

    return Number(value.toFixed(3));

}


// ==========================================
// AVERAGE METRIC
// ==========================================

function averageMetric(

    samples: PerformanceSample[],

    key: string,

): number | null {

    let total = 0;

    let count = 0;

    for (const sample of samples) {

        const value =
            numericMetric(sample, key);

        if (value !== null) {

            total += value;

            count += 1;

        }

    }

    return count > 0
        ? round(total / count)
        : null;

}


// ==========================================
// WEIGHTED AVERAGE
// ==========================================

function weightedAverageMetric(

    samples: PerformanceSample[],

    valueKey: string,

    weightKey: string,

): number | null {

    let weightedTotal = 0;

    let totalWeight = 0;

    for (const sample of samples) {

        const value =
            numericMetric(sample, valueKey);

        const weight =
            numericMetric(sample, weightKey);

        if (
            value === null ||
            weight === null ||
            weight <= 0
        ) {
            continue;
        }

        weightedTotal += value * weight;

        totalWeight += weight;

    }

    return totalWeight > 0

        ? round(weightedTotal / totalWeight)

        : null;

}


// ==========================================
// MAXIMUM METRIC
// ==========================================

function maximumMetric(

    samples: PerformanceSample[],

    key: string,

): number | null {

    let maximum: number | null = null;

    for (const sample of samples) {

        const value =
            numericMetric(sample, key);

        if (value === null) {
            continue;
        }

        maximum = maximum === null

            ? value

            : Math.max(maximum, value);

    }

    return maximum === null
        ? null
        : round(maximum);

}


// ==========================================
// BUILD PERFORMANCE SUMMARY
// ==========================================

export function summarizePerformance(

    samples: PerformanceSample[],

): PerformanceSummary {

    const totalFrames = samples.reduce(

        (total, sample) =>

            total +
            (numericMetric(sample, "samples") ?? 0),

        0

    );


    const averageFrameTimeMs =
        weightedAverageMetric(

            samples,

            "averageFrameTimeMs",

            "samples",

        );


    const averageFPS =

        averageFrameTimeMs !== null &&
        averageFrameTimeMs > 0

            ? round(1000 / averageFrameTimeMs)

            : null;


    const cpuSamples = samples.filter(

        sample =>

            (numericMetric(
                sample,
                "cpuNormalSamples"
            ) ?? 0) > 0

    );


    const validationKeys = [

        "countersValid",

        "lodCountersValid",

        "triangleCountersValid",

        "matrixCountersValid",

        "cpuSampleAccountingValid",

        "predictionFrameCountersValid",

        "predictionIntervalCountersValid",

        "predictionSampleAccountingValid",

        "predictionPopulationValid",

    ];


    const accountingFailures = samples.filter(

        sample => validationKeys.some(

            key => sample.metrics[key] === false

        )

    ).length;


    return {

        sampleCount: samples.length,

        totalFrames,

        averageFPS,

        averageFrameTimeMs,


        worstIntervalP95FrameTimeMs:
            maximumMetric(
                samples,
                "p95FrameTimeMs"
            ),


        maximumFrameTimeMs:
            maximumMetric(
                samples,
                "maxFrameTimeMs"
            ),


        averageAircraftCPUTimeMs:
            weightedAverageMetric(

                cpuSamples,

                "cpuAverageTimeMs",

                "cpuNormalSamples",

            ),


        worstIntervalP95CPUTimeMs:
            maximumMetric(

                cpuSamples,

                "cpuP95TimeMs",

            ),


        averageRenderedAircraft:
            averageMetric(
                samples,
                "renderedAircraftCount"
            ),


        averageFetchedAircraft:
            averageMetric(
                samples,
                "fetchedAircraftCount"
            ),


        averageDrawCalls:
            averageMetric(
                samples,
                "drawCalls"
            ),


        peakTriangles:
            maximumMetric(
                samples,
                "triangles"
            ),


        peakTextures:
            maximumMetric(
                samples,
                "textures"
            ),


        peakGeometries:
            maximumMetric(
                samples,
                "geometries"
            ),


        averagePredictionCacheHitPercentage:
            averageMetric(

                samples,

                "predictionCacheHitPercentage",

            ),


        averageExactPredictionReduction:
            averageMetric(

                samples,

                "exactPredictionReduction",

            ),


        averageMatrixUploadReduction:
            averageMetric(

                samples,

                "intervalUploadReduction",

            ),


        accountingFailures,

    };

}