"use client";

import {
    useState,
    useSyncExternalStore,
    type FormEvent,
    type ReactNode,
} from "react";

import {
    getCameraDistance,
    getServerCameraDistance,
    subscribeCameraDistance,
    requestCameraDistance,
    clampCameraDistance,
} from "@/lib/camera-control-store";

import { RENDER_CONFIG } from "@/lib/render-config";


// ==========================================
// CONFIGURATION
// ==========================================

const CAMERA_CONFIG = RENDER_CONFIG.camera;

const AIRCRAFT_CONFIG = RENDER_CONFIG.aircraft;

const EARTH_RADIUS = 5;

const ZOOM_FACTOR = 0.7;

const SHOW_DEBUG =
    process.env.NEXT_PUBLIC_ENABLE_PERF_MONITOR === "true";


// ==========================================
// TOOLBAR BUTTON
// ==========================================

interface ToolbarButtonProps {
    label: string;
    children: ReactNode;
    onClick: () => void;
    active?: boolean;
    disabled?: boolean;
    expanded?: boolean;
}

function ToolbarButton({
    label,
    children,
    onClick,
    active = false,
    disabled = false,
    expanded,
}: ToolbarButtonProps) {

    return (
        <button

            type="button"

            title={label}

            aria-label={label}

            aria-expanded={expanded}

            disabled={disabled}

            onClick={onClick}

            className={`
                flex h-11 w-11
                items-center justify-center
                rounded-md
                transition-colors
                focus-visible:outline-2
                focus-visible:outline-blue-600
                focus-visible:outline-offset-2
                disabled:cursor-not-allowed
                disabled:opacity-40
                ${
                    active

                        ? "bg-blue-100 text-blue-800"

                        : "text-slate-700 hover:bg-slate-100 hover:text-blue-800"
                }
            `}

        >
            {children}
        </button>
    );

}


// ==========================================
// SVG ICONS
// ==========================================

function PlusIcon() {

    return (
        <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
        >
            <path d="M12 5v14M5 12h14" />
        </svg>
    );

}


function MinusIcon() {

    return (
        <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
        >
            <path d="M5 12h14" />
        </svg>
    );

}


function GlobeIcon() {

    return (
        <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            aria-hidden="true"
        >
            <circle cx="12" cy="12" r="9" />

            <ellipse
                cx="12"
                cy="12"
                rx="4"
                ry="9"
            />

            <path d="M3 12h18M5 7h14M5 17h14" />
        </svg>
    );

}


function SettingsIcon() {

    return (
        <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            aria-hidden="true"
        >
            <path d="M4 6h16M4 12h16M4 18h16" />

            <circle
                cx="8"
                cy="6"
                r="2"
                fill="currentColor"
                stroke="none"
            />

            <circle
                cx="16"
                cy="12"
                r="2"
                fill="currentColor"
                stroke="none"
            />

            <circle
                cx="10"
                cy="18"
                r="2"
                fill="currentColor"
                stroke="none"
            />
        </svg>
    );

}


function CloseIcon() {

    return (
        <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            aria-hidden="true"
        >
            <path d="m6 6 12 12M18 6 6 18" />
        </svg>
    );

}


// ==========================================
// MAIN CAMERA CONTROL PANEL
// ==========================================

export default function CameraControlPanel() {


    // ======================================
    // CAMERA DISTANCE SUBSCRIPTION
    // ======================================

    const distance = useSyncExternalStore(
        subscribeCameraDistance,
        getCameraDistance,
        getServerCameraDistance
    );


    // ======================================
    // LOCAL STATE
    // ======================================

    const [expanded, setExpanded] =
        useState(false);

    const [draft, setDraft] =
        useState<string | null>(null);


    // ======================================
    // CAMERA METRICS
    // ======================================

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


    // ======================================
    // APPLY CAMERA DISTANCE
    // ======================================

    function applyDistance(value: number) {

        if (!Number.isFinite(value)) {
            return;
        }

        requestCameraDistance(
            clampCameraDistance(value)
        );

        setDraft(null);

    }


    // ======================================
    // PROPORTIONAL ZOOM
    // ======================================

    function zoomIn() {

        const altitude =
            distance - EARTH_RADIUS;

        applyDistance(
            EARTH_RADIUS +
            altitude * ZOOM_FACTOR
        );

    }


    function zoomOut() {

        const altitude =
            distance - EARTH_RADIUS;

        applyDistance(
            EARTH_RADIUS +
            altitude / ZOOM_FACTOR
        );

    }


    function globalView() {

        applyDistance(
            CAMERA_CONFIG.maxDistance
        );

    }


    // ======================================
    // EXACT DISTANCE INPUT
    // ======================================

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


    // ======================================
    // RENDER
    // ======================================

    return (

        <aside
            aria-label="Camera controls"
            className="
                absolute bottom-10 right-3 z-50
                flex items-end gap-3
                sm:bottom-6 sm:right-6
            "
        >

            {/* ================================= */}
            {/* DESKTOP PRECISION PANEL */}
            {/* ================================= */}

            {expanded && (

                <section
                    className="
                        absolute bottom-0 right-full mr-3
                        hidden
                        w-[280px]
                        max-w-[calc(100vw-6rem)]
                        max-h-[55dvh]
                        overflow-y-auto
                        rounded-lg
                        border border-slate-300
                        bg-white
                        text-slate-800
                        shadow-lg
                        sm:block
                        [scrollbar-width:thin]
                        [scrollbar-color:#cbd5e1_transparent]
                    "
                >

                    {/* PANEL HEADER */}

                    <header
                        className="
                            flex items-center
                            justify-between
                            border-b border-slate-200
                            bg-slate-50
                            px-4 py-3
                        "
                    >

                        <div
                            className="
                                flex items-center gap-2
                                text-sm font-semibold
                            "
                        >
                            <SettingsIcon />

                            Camera controls
                        </div>

                        <button
                            type="button"
                            aria-label="Close precision controls"
                            onClick={() => setExpanded(false)}
                            className="
                                rounded p-1
                                text-slate-500
                                hover:bg-slate-200
                                hover:text-slate-800
                            "
                        >
                            <CloseIcon />
                        </button>

                    </header>


                    {/* PANEL CONTENT */}

                    <div className="space-y-4 p-4">

                        {/* CAMERA DISTANCE */}

                        <div
                            className="
                                flex items-center
                                justify-between
                            "
                        >

                            <span
                                className="
                                    text-xs font-medium
                                    text-slate-600
                                "
                            >
                                Camera distance
                            </span>

                            <span
                                className="
                                    font-mono text-xl
                                    font-semibold
                                    tabular-nums
                                    text-blue-800
                                "
                            >
                                {distance.toFixed(3)}
                            </span>

                        </div>


                        {/* DISTANCE SLIDER */}

                        <div className="space-y-2">

                            <input

                                type="range"

                                aria-label="Camera distance"

                                min={
                                    CAMERA_CONFIG.minDistance
                                }

                                max={
                                    CAMERA_CONFIG.maxDistance
                                }

                                step={0.001}

                                value={distance}

                                onChange={(event) =>
                                    applyDistance(
                                        Number(event.target.value)
                                    )
                                }

                                className="
                                    w-full cursor-pointer
                                    accent-blue-700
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


                        {/* EXACT DISTANCE INPUT */}

                        <form
                            onSubmit={handleSubmit}
                            className="flex gap-2"
                        >

                            <input

                                type="number"

                                aria-label="Exact camera distance"

                                min={
                                    CAMERA_CONFIG.minDistance
                                }

                                max={
                                    CAMERA_CONFIG.maxDistance
                                }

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
                                    min-w-0 flex-1
                                    rounded-md
                                    border border-slate-300
                                    bg-slate-50
                                    px-3 py-2
                                    font-mono text-sm
                                    text-slate-800
                                    outline-none
                                    focus:border-blue-500
                                    focus:ring-2
                                    focus:ring-blue-100
                                "

                            />

                            <button
                                type="submit"
                                className="
                                    rounded-md
                                    bg-blue-700
                                    px-4 py-2
                                    text-xs font-semibold
                                    text-white
                                    hover:bg-blue-800
                                "
                            >
                                Apply
                            </button>

                        </form>


                        {/* CAMERA PRESETS */}

                        <div className="space-y-2">

                            <p
                                className="
                                    text-[10px]
                                    font-semibold uppercase
                                    tracking-wider
                                    text-slate-500
                                "
                            >
                                View presets
                            </p>

                            <div className="grid grid-cols-3 gap-2">

                                {[
                                    {
                                        label: "Close-up",
                                        value: CAMERA_CONFIG.minDistance,
                                    },
                                    {
                                        label: "Regional",
                                        value: 10,
                                    },
                                    {
                                        label: "Global",
                                        value: CAMERA_CONFIG.maxDistance,
                                    },
                                ].map((preset) => (

                                    <button

                                        key={preset.label}

                                        type="button"

                                        onClick={() =>
                                            applyDistance(
                                                preset.value
                                            )
                                        }

                                        className={`
                                            rounded-md border
                                            py-2 text-xs
                                            font-medium
                                            transition-colors
                                            ${
                                                Math.abs(
                                                    distance -
                                                    preset.value
                                                ) < 0.005

                                                    ? "border-blue-200 bg-blue-50 text-blue-800"

                                                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                                            }
                                        `}

                                    >
                                        {preset.label}
                                    </button>

                                ))}

                            </div>

                        </div>


                        {/* DEVELOPMENT METRICS */}

                        {SHOW_DEBUG && (

                            <div
                                className="
                                    space-y-2
                                    rounded-md
                                    border border-slate-200
                                    bg-slate-50
                                    p-3 text-[11px]
                                "
                            >

                                <p
                                    className="
                                        mb-2 font-semibold
                                        uppercase tracking-wide
                                        text-slate-500
                                    "
                                >
                                    Rendering diagnostics
                                </p>

                                <div className="flex justify-between">

                                    <span className="text-slate-600">
                                        Target aircraft size
                                    </span>

                                    <span className="font-mono text-slate-800">
                                        {targetPixelSize.toFixed(2)} px
                                    </span>

                                </div>

                                <div className="flex justify-between">

                                    <span className="text-slate-600">
                                        Zoom ratio
                                    </span>

                                    <span className="font-mono text-slate-800">
                                        {(zoomRatio * 100).toFixed(1)}%
                                    </span>

                                </div>

                            </div>

                        )}

                    </div>


                    {/* FOOTER */}

                    <footer
                        className="
                            border-t border-slate-200
                            bg-slate-50
                            px-4 py-2.5
                            text-[10px]
                            leading-relaxed
                            text-slate-600
                        "
                    >
                        Scroll to zoom. Drag to rotate the globe.
                    </footer>

                </section>

            )}


            {/* ================================= */}
            {/* RESPONSIVE CAMERA TOOLBAR */}
            {/* ================================= */}

            <div
                className="
                    flex flex-col items-center
                    gap-0.5 rounded-lg
                    border border-slate-300
                    bg-white p-0.5
                    shadow-md
                    sm:gap-1 sm:p-1
                "
            >

                {/* ZOOM IN */}

                <ToolbarButton

                    label="Zoom in"

                    onClick={zoomIn}

                    disabled={
                        distance <=
                        CAMERA_CONFIG.minDistance + 0.001
                    }

                >
                    <PlusIcon />
                </ToolbarButton>


                <div className="h-px w-8 bg-slate-200" />


                {/* ZOOM OUT */}

                <ToolbarButton

                    label="Zoom out"

                    onClick={zoomOut}

                    disabled={
                        distance >=
                        CAMERA_CONFIG.maxDistance - 0.001
                    }

                >
                    <MinusIcon />
                </ToolbarButton>


                <div className="h-px w-8 bg-slate-200" />


                {/* GLOBAL VIEW */}

                <ToolbarButton
                    label="Global view"
                    onClick={globalView}
                >
                    <GlobeIcon />
                </ToolbarButton>


                {/* DESKTOP-ONLY SEPARATOR */}

                <div
                    className="
                        hidden h-px w-8
                        bg-slate-200 sm:block
                    "
                />


                {/* DESKTOP-ONLY PRECISION CONTROL */}

                <div className="hidden sm:contents">

                    <ToolbarButton

                        label={
                            expanded

                                ? "Hide precision controls"

                                : "Show precision controls"
                        }

                        active={expanded}

                        expanded={expanded}

                        onClick={() =>
                            setExpanded(previous => !previous)
                        }

                    >
                        <SettingsIcon />
                    </ToolbarButton>

                </div>

            </div>

        </aside>

    );

}