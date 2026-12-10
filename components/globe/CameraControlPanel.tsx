"use client";

import {
    useState,
    useSyncExternalStore,
    type FormEvent,
} from "react";

import {
    getCameraDistance,
    getServerCameraDistance,
    subscribeCameraDistance,
    requestCameraDistance,
    clampCameraDistance,
} from "@/lib/camera-control-store";

import { RENDER_CONFIG } from "@/lib/render-config";


// CONFIGURATION

const CAMERA_CONFIG = RENDER_CONFIG.camera;

const AIRCRAFT_CONFIG = RENDER_CONFIG.aircraft;


// CAMERA CONTROL PANEL

export default function CameraControlPanel() {

    // SUBSCRIBE TO ACTUAL CAMERA DISTANCE

    const distance = useSyncExternalStore(
        subscribeCameraDistance,
        getCameraDistance,
        getServerCameraDistance
    );


    // LOCAL UI STATE

    const [collapsed, setCollapsed] =
        useState(false);

    const [draft, setDraft] =
        useState<string | null>(null);


    // CALCULATE TARGET AIRCRAFT SIZE

    const zoomRatio = Math.min(
        1,
        Math.max(
            0,
            (
                CAMERA_CONFIG.maxDistance -
                distance
            ) /
            (
                CAMERA_CONFIG.maxDistance -
                CAMERA_CONFIG.minDistance
            )
        )
    );

    const targetPixelSize =

        AIRCRAFT_CONFIG.minPixelSize +

        (
            AIRCRAFT_CONFIG.maxPixelSize -
            AIRCRAFT_CONFIG.minPixelSize
        ) * Math.pow(zoomRatio, 3);


    // APPLY EXACT DISTANCE

    function applyDistance(value: number) {

        if (!Number.isFinite(value)) {
            return;
        }

        const nextDistance =
            clampCameraDistance(value);

        requestCameraDistance(nextDistance);

        setDraft(null);
    }


    // HANDLE NUMERIC INPUT

    function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {

        event.preventDefault();

        const value =
            draft ?? distance.toFixed(3);

        if (value.trim() === "") {

            setDraft(null);

            return;
        }

        applyDistance(Number(value));
    }


    // RENDER

    return (

        <aside
            className="
                absolute bottom-6 right-6 z-50
                w-[300px] max-w-[calc(100%-3rem)]
                rounded-xl
                border border-slate-700/70
                bg-[#090d15]/95
                text-slate-200
                shadow-xl
                backdrop-blur-md
            "
            aria-label="Precision camera controls"
        >

            {/* PANEL HEADER */}

            <button
                type="button"
                onClick={() =>
                    setCollapsed(!collapsed)
                }
                aria-expanded={!collapsed}
                aria-controls="camera-panel-content"
                className="
                    flex w-full items-center
                    justify-between
                    px-4 py-3
                "
            >

                <div className="flex items-center gap-2">

                    <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                    >
                        <path d="M4 7h16" />
                        <path d="M4 12h16" />
                        <path d="M4 17h16" />

                        <circle
                            cx="8"
                            cy="7"
                            r="2"
                            fill="#090d15"
                        />

                        <circle
                            cx="16"
                            cy="12"
                            r="2"
                            fill="#090d15"
                        />

                        <circle
                            cx="10"
                            cy="17"
                            r="2"
                            fill="#090d15"
                        />
                    </svg>

                    <span className="text-sm font-medium">
                        Camera Controls
                    </span>

                </div>

                <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    className={
                        collapsed
                            ? "rotate-180"
                            : ""
                    }
                >
                    <path d="m6 15 6-6 6 6" />
                </svg>

            </button>


            {!collapsed && (

                <div
                    id="camera-panel-content"
                    className="
                        space-y-4
                        border-t border-slate-800
                        p-4
                    "
                >

                    {/* ACTUAL CAMERA DISTANCE */}

                    <div
                        className="
                            flex items-center
                            justify-between
                        "
                    >

                        <span className="text-xs text-slate-400">
                            Camera Distance
                        </span>

                        <span
                            className="
                                font-mono text-xl
                                text-cyan-400
                                tabular-nums
                            "
                        >
                            {distance.toFixed(3)}
                        </span>

                    </div>


                    {/* PRECISION SLIDER */}

                    <div className="space-y-2">

                        <input
                            type="range"
                            aria-label="Camera distance slider"

                            min={CAMERA_CONFIG.minDistance}
                            max={CAMERA_CONFIG.maxDistance}

                            step={0.001}

                            value={distance}

                            onChange={(event) =>
                                applyDistance(
                                    Number(event.target.value)
                                )
                            }

                            className="
                                w-full cursor-pointer
                                accent-cyan-400
                            "
                        />

                        <div
                            className="
                                flex justify-between
                                font-mono text-[10px]
                                text-slate-500
                            "
                        >

                            <span>
                                {CAMERA_CONFIG.minDistance.toFixed(3)}
                            </span>

                            <span>
                                {CAMERA_CONFIG.maxDistance.toFixed(3)}
                            </span>

                        </div>

                    </div>


                    {/* EXACT NUMERIC INPUT */}

                    <form
                        onSubmit={handleSubmit}
                        className="flex gap-2"
                    >

                        <input
                            type="number"
                            aria-label="Exact camera distance"

                            min={CAMERA_CONFIG.minDistance}
                            max={CAMERA_CONFIG.maxDistance}

                            step={0.001}

                            required

                            value={
                                draft ??
                                distance.toFixed(3)
                            }

                            onChange={(event) =>
                                setDraft(event.target.value)
                            }

                            onKeyDown={(event) => {

                                if (event.key === "Escape") {

                                    setDraft(null);

                                }

                            }}

                            className="
                                min-w-0 flex-1 rounded-md
                                border border-slate-700
                                bg-[#101722]
                                px-3 py-2
                                font-mono text-sm
                                outline-none
                                focus:border-cyan-400
                            "
                        />

                        <button
                            type="submit"
                            className="
                                rounded-md
                                bg-cyan-400/10
                                px-4 py-2
                                text-xs font-medium
                                text-cyan-400
                                hover:bg-cyan-400/20
                            "
                        >
                            Apply
                        </button>

                    </form>


                    {/* CAMERA PRESETS */}

                    <div className="grid grid-cols-3 gap-2">

                        <button
                            type="button"

                            onClick={() =>
                                applyDistance(
                                    CAMERA_CONFIG.minDistance
                                )
                            }

                            className="
                                rounded-md
                                border border-slate-700
                                py-2 text-xs
                                hover:border-cyan-400
                            "
                        >
                            Close-up
                        </button>

                        <button
                            type="button"

                            onClick={() =>
                                applyDistance(10)
                            }

                            className="
                                rounded-md
                                border border-slate-700
                                py-2 text-xs
                                hover:border-cyan-400
                            "
                        >
                            Regional
                        </button>

                        <button
                            type="button"

                            onClick={() =>
                                applyDistance(
                                    CAMERA_CONFIG.maxDistance
                                )
                            }

                            className="
                                rounded-md
                                border border-slate-700
                                py-2 text-xs
                                hover:border-cyan-400
                            "
                        >
                            Global
                        </button>

                    </div>


                    {/* DEBUG INFORMATION */}

                    <div
                        className="
                            space-y-2
                            border-t border-slate-800
                            pt-3 text-xs
                        "
                    >

                        <div className="flex justify-between">

                            <span className="text-slate-500">
                                Target aircraft size
                            </span>

                            <span className="font-mono">
                                {targetPixelSize.toFixed(2)} px
                            </span>

                        </div>

                        <div className="flex justify-between">

                            <span className="text-slate-500">
                                Zoom ratio
                            </span>

                            <span className="font-mono">
                                {(zoomRatio * 100).toFixed(1)}%
                            </span>

                        </div>

                    </div>

                </div>

            )}

        </aside>

    );

}