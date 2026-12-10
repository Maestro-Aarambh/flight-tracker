"use client";

import {
    useEffect,
    useRef,
    useState,
} from "react";

import { z } from "zod";

import {
    FlightSchema,
    type Flight,
} from "@/lib/flight";


const SEARCH_DEBOUNCE_MS = 350;

const SearchResponseSchema = z.object({

    success: z.literal(true),

    snapshotTime: z.number(),

    count: z.number(),

    flights: z.array(FlightSchema),

});


interface FlightSearchProps {

    onAircraftSelect: (flight: Flight) => void;

}


// ==========================================
// SEARCH ICON
// ==========================================

function SearchIcon() {

    return (
        <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            aria-hidden="true"
        >
            <circle cx="11" cy="11" r="7" />

            <path d="m16 16 4 4" />
        </svg>
    );

}


// ==========================================
// AIRCRAFT ICON
// ==========================================

function AircraftIcon() {

    return (
        <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
        >
            <path d="
                M12 2
                c1 0 1.5 1 1.5 2.5
                V9 L22 14 V16
                L13.5 13.5 V19
                L17 21 V22 L12 21
                L7 22 V21 L10.5 19
                V13.5 L2 16 V14
                L10.5 9 V4.5
                C10.5 3 11 2 12 2
            " />
        </svg>
    );

}


// ==========================================
// MAIN SEARCH COMPONENT
// ==========================================

export default function FlightSearch({
    onAircraftSelect,
}: FlightSearchProps) {

    const containerRef = useRef<HTMLDivElement>(null);

    const inputRef = useRef<HTMLInputElement>(null);

    const [query, setQuery] = useState("");

    const [results, setResults] = useState<Flight[]>([]);

    const [loading, setLoading] = useState(false);

    const [error, setError] = useState<string | null>(null);

    const [open, setOpen] = useState(false);

    const [activeIndex, setActiveIndex] = useState(-1);

    const normalizedQuery = query
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "");


    // ======================================
    // DEBOUNCED GLOBAL SEARCH
    // ======================================

    useEffect(() => {

        if (!open || normalizedQuery.length < 2) {
            return;
        }

        if (!/^[A-Z0-9]{2,16}$/.test(normalizedQuery)) {
            return;
        }

        const controller = new AbortController();

        const timer = setTimeout(async () => {

            try {

                const params = new URLSearchParams({
                    q: normalizedQuery,
                });

                const response = await fetch(
                    `/api/flights/search?${params}`,
                    {
                        signal: controller.signal,
                        cache: "no-store",
                    }
                );

                if (!response.ok) {

                    throw new Error(
                        response.status === 503
                            ? "Live aircraft data is unavailable"
                            : "Aircraft search failed"
                    );

                }

                const data = SearchResponseSchema.parse(
                    await response.json()
                );

                if (controller.signal.aborted) {
                    return;
                }

                setResults(data.flights);

                setError(null);

                setActiveIndex(-1);

            } catch (error) {

                if (controller.signal.aborted) {
                    return;
                }

                setResults([]);

                setError(
                    error instanceof Error
                        ? error.message
                        : "Unable to search aircraft"
                );

            } finally {

                if (!controller.signal.aborted) {
                    setLoading(false);
                }

            }

        }, SEARCH_DEBOUNCE_MS);

        return () => {

            clearTimeout(timer);

            controller.abort();

        };

    }, [normalizedQuery, open]);


    // ======================================
    // CLOSE WHEN CLICKING OUTSIDE
    // ======================================

    useEffect(() => {

        function handleOutsideClick(event: PointerEvent) {

            if (
                containerRef.current &&
                event.target instanceof Node &&
                !containerRef.current.contains(event.target)
            ) {

                setOpen(false);

            }

        }

        document.addEventListener(
            "pointerdown",
            handleOutsideClick
        );

        return () => {

            document.removeEventListener(
                "pointerdown",
                handleOutsideClick
            );

        };

    }, []);


    // ======================================
    // CHANGE SEARCH QUERY
    // ======================================

    function handleQueryChange(value: string) {

        const normalized = value
            .trim()
            .toUpperCase()
            .replace(/\s+/g, "");

        setQuery(value);

        setResults([]);

        setError(null);

        setActiveIndex(-1);

        setOpen(true);

        setLoading(
            /^[A-Z0-9]{2,16}$/.test(normalized)
        );

    }


    // ======================================
    // SELECT RESULT
    // ======================================

    function selectAircraft(flight: Flight) {

        setOpen(false);

        setLoading(false);

        setQuery(
            flight.callsign?.trim() ||
            flight.icao24.toUpperCase()
        );

        setResults([]);

        setActiveIndex(-1);

        inputRef.current?.blur();

        onAircraftSelect(flight);

    }


    // ======================================
    // CLEAR SEARCH
    // ======================================

    function clearSearch() {

        setQuery("");

        setResults([]);

        setError(null);

        setLoading(false);

        setActiveIndex(-1);

        setOpen(true);

        inputRef.current?.focus();

    }


    // ======================================
    // KEYBOARD NAVIGATION
    // ======================================

    function handleKeyDown(
        event: React.KeyboardEvent<HTMLInputElement>
    ) {

        if (event.key === "Escape") {

            setOpen(false);

            inputRef.current?.blur();

            return;

        }

        if (!open || results.length === 0) {
            return;
        }

        if (event.key === "ArrowDown") {

            event.preventDefault();

            setActiveIndex((previous) =>
                Math.min(
                    previous + 1,
                    results.length - 1
                )
            );

        }

        if (event.key === "ArrowUp") {

            event.preventDefault();

            setActiveIndex((previous) =>
                Math.max(previous - 1, 0)
            );

        }

        if (event.key === "Enter") {

            event.preventDefault();

            const index =
                activeIndex >= 0 ? activeIndex : 0;

            const flight = results[index];

            if (flight) {
                selectAircraft(flight);
            }

        }

    }


    // ======================================
    // RENDER
    // ======================================

    return (

        <div
            ref={containerRef}
            className="
                absolute right-4 top-4 z-[60]
                w-[340px]
                max-w-[calc(100%-2rem)]
            "
        >

            {/* SEARCH INPUT */}

            <div
                className="
                    flex items-center gap-3
                    rounded-md border
                    border-neutral-300
                    bg-[#fafafa]
                    px-3 py-3
                    text-neutral-700
                    shadow-md
                "
            >

                <span className="shrink-0 text-neutral-500">
                    <SearchIcon />
                </span>

                <input

                    ref={inputRef}

                    type="text"

                    value={query}

                    maxLength={20}

                    autoComplete="off"

                    spellCheck={false}

                    placeholder="Search callsign or ICAO24"

                    aria-label="Search aircraft"

                    onChange={(event) =>
                        handleQueryChange(event.target.value)
                    }

                    onFocus={() =>
                        handleQueryChange(query)
                    }

                    onKeyDown={handleKeyDown}

                    className="
                        min-w-0 flex-1
                        bg-transparent
                        text-sm text-neutral-900
                        outline-none
                        placeholder:text-neutral-500
                    "

                />

                {query && (

                    <button

                        type="button"

                        aria-label="Clear aircraft search"

                        onClick={clearSearch}

                        className="
                            shrink-0 rounded-sm
                            p-1 text-neutral-500
                            hover:bg-neutral-200
                            hover:text-neutral-900
                        "

                    >

                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            aria-hidden="true"
                        >
                            <path d="m6 6 12 12M18 6 6 18" />
                        </svg>

                    </button>

                )}

            </div>


            {/* SEARCH DROPDOWN */}

            {open && (

                <div
                    className="
                        mt-2 overflow-hidden
                        rounded-md border
                        border-neutral-300
                        bg-[#fafafa]
                        text-neutral-900
                        shadow-lg
                    "
                >

                    {/* SEARCH HEADER */}

                    <div
                        className="
                            border-b border-neutral-200
                            px-3 py-2
                            text-[10px] font-medium
                            uppercase tracking-wide
                            text-neutral-500
                        "
                    >
                        Global aircraft search
                    </div>


                    {/* SEARCH HINT */}

                    {normalizedQuery.length < 2 && (

                        <p className="px-4 py-5 text-xs text-neutral-500">

                            Enter at least two characters.
                            Search by callsign or ICAO24.

                        </p>

                    )}


                    {/* INVALID QUERY */}

                    {normalizedQuery.length >= 2 &&
                        !/^[A-Z0-9]{2,16}$/.test(
                            normalizedQuery
                        ) && (

                            <p className="px-4 py-5 text-xs text-neutral-500">

                                Enter a valid aircraft identifier.

                            </p>

                        )}


                    {/* LOADING */}

                    {loading && (

                        <div
                            className="
                                flex items-center gap-3
                                px-4 py-5
                                text-xs text-neutral-500
                            "
                        >

                            <span
                                className="
                                    h-4 w-4 animate-spin
                                    rounded-full
                                    border-2 border-neutral-300
                                    border-t-neutral-700
                                "
                            />

                            Searching aircraft...

                        </div>

                    )}


                    {/* ERROR */}

                    {!loading && error && (

                        <p className="px-4 py-5 text-xs text-neutral-600">
                            {error}
                        </p>

                    )}


                    {/* NO RESULTS */}

                    {!loading &&
                        !error &&
                        /^[A-Z0-9]{2,16}$/.test(normalizedQuery) &&
                        results.length === 0 && (

                            <div className="px-4 py-5">

                                <p className="text-xs font-medium">
                                    No aircraft found
                                </p>

                                <p
                                    className="
                                        mt-1 text-[11px]
                                        leading-relaxed
                                        text-neutral-500
                                    "
                                >

                                    No matching aircraft exists
                                    in the latest telemetry snapshot.

                                </p>

                            </div>

                        )}


                    {/* SEARCH RESULTS */}

                    {!loading && results.length > 0 && (

                        <div className="max-h-[400px] overflow-y-auto">

                            {results.map((flight, index) => {

                                const isActive =
                                    index === activeIndex;

                                const speed =
                                    flight.velocityMps !== null

                                        ? Math.round(
                                            flight.velocityMps *
                                            3600 / 1852
                                        )

                                        : null;

                                return (

                                    <button

                                        key={flight.icao24}

                                        type="button"

                                        onClick={() =>
                                            selectAircraft(flight)
                                        }

                                        onMouseEnter={() =>
                                            setActiveIndex(index)
                                        }

                                        className={`
                                            flex w-full items-center
                                            gap-3 border-b
                                            border-neutral-200
                                            px-3 py-3
                                            text-left
                                            transition-colors
                                            last:border-b-0
                                            ${
                                                isActive
                                                    ? "bg-neutral-200"
                                                    : "hover:bg-neutral-100"
                                            }
                                        `}

                                    >

                                        {/* AIRCRAFT ICON */}

                                        <span
                                            className="
                                                flex h-10 w-10
                                                shrink-0 items-center
                                                justify-center
                                                rounded-md
                                                bg-[#e8edf3]
                                                text-[#164e9b]
                                            "
                                        >
                                            <AircraftIcon />
                                        </span>


                                        {/* AIRCRAFT IDENTITY */}

                                        <span className="min-w-0 flex-1">

                                            <span
                                                className="
                                                    block truncate
                                                    text-sm font-semibold
                                                    text-neutral-900
                                                "
                                            >

                                                {flight.callsign?.trim() ||
                                                    flight.icao24.toUpperCase()}

                                            </span>

                                            <span
                                                className="
                                                    mt-1 block truncate
                                                    text-[11px]
                                                    text-neutral-500
                                                "
                                            >

                                                {flight.originCountry ||
                                                    "Unknown country"}

                                                {" · "}

                                                {flight.icao24.toUpperCase()}

                                            </span>

                                        </span>


                                        {/* TELEMETRY */}

                                        <span className="shrink-0 text-right">

                                            <span
                                                className="
                                                    block text-xs
                                                    font-medium
                                                    tabular-nums
                                                "
                                            >

                                                {speed !== null
                                                    ? `${speed} kt`
                                                    : "—"}

                                            </span>

                                            <span
                                                className="
                                                    mt-1 block
                                                    text-[10px]
                                                    text-neutral-500
                                                "
                                            >

                                                {flight.onGround
                                                    ? "On ground"
                                                    : "Airborne"}

                                            </span>

                                        </span>

                                    </button>

                                );

                            })}

                        </div>

                    )}


                    {/* SEARCH FOOTER */}

                    <div
                        className="
                            border-t border-neutral-200
                            bg-neutral-100
                            px-3 py-2
                            text-[10px]
                            text-neutral-500
                        "
                    >

                        Searching the latest global telemetry snapshot

                    </div>

                </div>

            )}

        </div>

    );

}