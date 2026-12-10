"use client";

import {
    useEffect,
    useRef,
    useState,
    useId,
    type KeyboardEvent,
} from "react";

import { z } from "zod";

import {
    FlightSchema,
    type Flight,
} from "@/lib/flight";


// ==========================================
// CONFIGURATION
// ==========================================

const SEARCH_DEBOUNCE_MS = 350;

const VALID_QUERY = /^[A-Z0-9]{2,16}$/;


const SearchResponseSchema = z.object({

    success: z.literal(true),

    snapshotTime: z.number(),

    count: z.number(),

    flights: z.array(FlightSchema),

});


// ==========================================
// TYPES
// ==========================================

interface FlightSearchProps {

    onAircraftSelect: (flight: Flight) => void;

}


// ==========================================
// NORMALIZE SEARCH QUERY
// ==========================================

function normalizeQuery(value: string): string {

    return value

        .trim()

        .toUpperCase()

        .replace(/\s+/g, "");

}


// ==========================================
// SVG ICONS
// ==========================================

function SearchIcon() {

    return (

        <svg

            width="20"

            height="20"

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


function AircraftIcon() {

    return (

        <svg

            width="21"

            height="21"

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


function ChevronIcon() {

    return (

        <svg

            width="15"

            height="15"

            viewBox="0 0 24 24"

            fill="none"

            stroke="currentColor"

            strokeWidth="1.7"

            strokeLinecap="round"

            strokeLinejoin="round"

            aria-hidden="true"

        >

            <path d="m9 18 6-6-6-6" />

        </svg>

    );

}


function DatabaseIcon() {

    return (

        <svg

            width="14"

            height="14"

            viewBox="0 0 24 24"

            fill="none"

            stroke="currentColor"

            strokeWidth="1.5"

            aria-hidden="true"

        >

            <ellipse cx="12" cy="5" rx="8" ry="3" />

            <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" />

            <path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />

        </svg>

    );

}


// ==========================================
// MAIN SEARCH COMPONENT
// ==========================================

export default function FlightSearch({

    onAircraftSelect,

}: FlightSearchProps) {


    // ======================================
    // REFS
    // ======================================

    const containerRef =
        useRef<HTMLDivElement>(null);

    const inputRef =
        useRef<HTMLInputElement>(null);

    const resultsRef =
        useRef<HTMLDivElement>(null);

    const listId = useId();


    // ======================================
    // LOCAL STATE
    // ======================================

    const [query, setQuery] =
        useState("");

    const [results, setResults] =
        useState<Flight[]>([]);

    const [loading, setLoading] =
        useState(false);

    const [error, setError] =
        useState<string | null>(null);

    const [open, setOpen] =
        useState(false);

    const [activeIndex, setActiveIndex] =
        useState(-1);


    const normalizedQuery =
        normalizeQuery(query);

    const validQuery =
        VALID_QUERY.test(normalizedQuery);


    // ======================================
    // DEBOUNCED GLOBAL SEARCH
    // ======================================

    useEffect(() => {

        if (!open || !validQuery) {

            return;

        }


        const controller =
            new AbortController();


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

                            ? "Live aircraft data is unavailable."

                            : "Unable to complete aircraft search."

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

                        : "Unable to search aircraft."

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

    }, [

        normalizedQuery,

        validQuery,

        open,

    ]);


    // ======================================
    // CLOSE WHEN CLICKING OUTSIDE
    // ======================================

    useEffect(() => {

        function handleOutsideClick(

            event: PointerEvent

        ) {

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
    // KEEP KEYBOARD SELECTION VISIBLE
    // ======================================

    useEffect(() => {

        if (activeIndex < 0) {

            return;

        }


        const activeResult =

            resultsRef.current?.children[activeIndex];


        activeResult?.scrollIntoView({

            block: "nearest",

            behavior: "auto",

        });

    }, [activeIndex]);


    // ======================================
    // CHANGE SEARCH QUERY
    // ======================================

    function handleQueryChange(value: string) {

        const nextQuery =
            normalizeQuery(value);


        setQuery(value);


        // Do not restart an identical normalized
        // query while its dropdown is already open.

        if (

            nextQuery === normalizedQuery &&

            open

        ) {

            return;

        }


        setResults([]);

        setError(null);

        setActiveIndex(-1);

        setOpen(true);

        setLoading(

            VALID_QUERY.test(nextQuery)

        );

    }


    // ======================================
    // OPEN SEARCH
    // ======================================

    function openSearch() {

        if (open) {

            return;

        }


        setResults([]);

        setError(null);

        setActiveIndex(-1);

        setLoading(validQuery);

        setOpen(true);

    }


    // ======================================
    // SELECT AIRCRAFT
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

        event: KeyboardEvent<HTMLInputElement>

    ) {

        if (event.key === "Escape") {

            setOpen(false);

            inputRef.current?.blur();

            return;

        }


        if (

            event.key === "ArrowDown" &&

            !open

        ) {

            event.preventDefault();

            openSearch();

            return;

        }


        if (

            !open ||

            results.length === 0

        ) {

            return;

        }


        if (event.key === "ArrowDown") {

            event.preventDefault();


            setActiveIndex(previous =>

                Math.min(

                    previous + 1,

                    results.length - 1

                )

            );

        }


        if (event.key === "ArrowUp") {

            event.preventDefault();


            setActiveIndex(previous =>

                Math.max(previous - 1, 0)

            );

        }


        if (event.key === "Enter") {

            event.preventDefault();


            const index =

                activeIndex >= 0

                    ? activeIndex

                    : 0;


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
                w-[350px]
                max-w-[calc(100%-2rem)]
                sm:right-6
            "

        >


            {/* ================================= */}
            {/* SEARCH INPUT */}
            {/* ================================= */}

            <div

                className={`
                    flex items-center gap-3
                    rounded-lg border
                    bg-white px-3 py-3
                    text-slate-700
                    shadow-sm
                    transition-colors
                    ${
                        open

                            ? "border-blue-300 ring-2 ring-blue-100"

                            : "border-slate-300 hover:border-slate-400"
                    }
                `}

            >

                <span className="shrink-0 text-slate-500">

                    <SearchIcon />

                </span>


                <input

                    ref={inputRef}

                    type="text"

                    role="combobox"

                    aria-label="Search aircraft"

                    aria-autocomplete="list"

                    aria-expanded={open}

                    aria-controls={open ? listId : undefined}

                    aria-activedescendant={

                        open &&

                        activeIndex >= 0 &&

                        activeIndex < results.length

                            ? `${listId}-${activeIndex}`

                            : undefined

                    }

                    value={query}

                    maxLength={20}

                    autoComplete="off"

                    spellCheck={false}

                    placeholder="Search callsign or ICAO24"

                    onChange={(event) =>

                        handleQueryChange(event.target.value)

                    }

                    onFocus={openSearch}

                    onKeyDown={handleKeyDown}

                    className="
                        min-w-0 flex-1
                        bg-transparent
                        text-sm text-slate-800
                        outline-none
                        placeholder:text-slate-500
                    "

                />


                {query && (

                    <button

                        type="button"

                        aria-label="Clear aircraft search"

                        onClick={clearSearch}

                        className="
                            shrink-0 rounded-md
                            p-1 text-slate-500
                            transition-colors
                            hover:bg-slate-100
                            hover:text-slate-800
                        "

                    >

                        <CloseIcon />

                    </button>

                )}

            </div>


            {/* ================================= */}
            {/* SEARCH DROPDOWN */}
            {/* ================================= */}

            {open && (

                <div

                    className="
                        mt-2 overflow-hidden
                        rounded-lg border
                        border-slate-300
                        bg-white
                        text-slate-800
                        shadow-lg
                    "

                >


                    {/* SEARCH HEADER */}

                    <header

                        className="
                            flex items-center
                            justify-between gap-2
                            border-b border-slate-200
                            bg-slate-50
                            px-4 py-3
                        "

                    >

                        <span

                            className="
                                text-[10px]
                                font-semibold uppercase
                                tracking-wider
                                text-slate-600
                            "

                        >

                            Global aircraft search

                        </span>


                        {!loading &&

                            !error &&

                            validQuery && (

                                <span

                                    className="
                                        text-[11px]
                                        tabular-nums
                                        text-slate-500
                                    "

                                >

                                    {results.length}{" "}

                                    {results.length === 1

                                        ? "aircraft"

                                        : "aircraft"}

                                </span>

                            )}

                    </header>


                    {/* STATUS MESSAGES */}

                    <div aria-live="polite">


                        {/* SEARCH HINT */}

                        {normalizedQuery.length < 2 && (

                            <div className="px-4 py-5">

                                <p

                                    className="
                                        text-sm font-medium
                                        text-slate-700
                                    "

                                >

                                    Find an aircraft

                                </p>


                                <p

                                    className="
                                        mt-1 text-xs
                                        leading-relaxed
                                        text-slate-500
                                    "

                                >

                                    Enter at least two characters.

                                    Search using a callsign or

                                    ICAO24 identifier.

                                </p>


                                <div

                                    className="
                                        mt-3 flex flex-wrap
                                        gap-2
                                    "

                                >

                                    {["IGO", "BAW", "80156D"].map(

                                        example => (

                                            <button

                                                key={example}

                                                type="button"

                                                onClick={() => {

                                                    handleQueryChange(example);

                                                    inputRef.current?.focus();

                                                }}

                                                className="
                                                    rounded-md
                                                    border border-slate-200
                                                    bg-slate-50
                                                    px-2.5 py-1.5
                                                    font-mono text-[11px]
                                                    text-slate-600
                                                    hover:border-blue-200
                                                    hover:bg-blue-50
                                                    hover:text-blue-800
                                                "

                                            >

                                                {example}

                                            </button>

                                        )

                                    )}

                                </div>

                            </div>

                        )}


                        {/* INVALID QUERY */}

                        {normalizedQuery.length >= 2 &&

                            !validQuery && (

                                <p

                                    className="
                                        px-4 py-5 text-xs
                                        leading-relaxed
                                        text-slate-600
                                    "

                                >

                                    Enter a valid aircraft identifier

                                    containing letters and numbers.

                                </p>

                            )}


                        {/* LOADING */}

                        {loading && validQuery && (

                            <div

                                className="
                                    flex items-center gap-3
                                    px-4 py-5
                                    text-xs text-slate-600
                                "

                            >

                                <span

                                    className="
                                        h-4 w-4 animate-spin
                                        rounded-full
                                        border-2 border-blue-100
                                        border-t-blue-700
                                    "

                                />

                                Searching aircraft...

                            </div>

                        )}


                        {/* ERROR */}

                        {!loading && error && (

                            <div

                                className="
                                    px-4 py-5
                                    text-xs leading-relaxed
                                    text-slate-600
                                "

                            >

                                <p

                                    className="
                                        font-medium
                                        text-slate-800
                                    "

                                >

                                    Search unavailable

                                </p>


                                <p className="mt-1">

                                    {error}

                                </p>

                            </div>

                        )}


                        {/* NO RESULTS */}

                        {!loading &&

                            !error &&

                            validQuery &&

                            results.length === 0 && (

                                <div

                                    className="
                                        flex flex-col items-center
                                        px-4 py-7 text-center
                                    "

                                >

                                    <div

                                        className="
                                            mb-3 grid h-11 w-11
                                            place-items-center
                                            rounded-lg
                                            bg-slate-100
                                            text-slate-400
                                        "

                                    >

                                        <SearchIcon />

                                    </div>


                                    <p

                                        className="
                                            text-sm font-medium
                                            text-slate-800
                                        "

                                    >

                                        No aircraft found

                                    </p>


                                    <p

                                        className="
                                            mt-1 max-w-[240px]
                                            text-xs leading-relaxed
                                            text-slate-500
                                        "

                                    >

                                        No matching aircraft exists

                                        in the latest telemetry snapshot.

                                    </p>

                                </div>

                            )}

                    </div>


                    {/* ================================= */}
                    {/* SEARCH RESULTS */}
                    {/* ================================= */}

                    <div

                        ref={resultsRef}

                        id={listId}

                        role="listbox"

                        aria-label="Matching aircraft"

                        className="
                            max-h-[min(400px,45dvh)]
                            overflow-y-auto
                            overscroll-contain
                            [scrollbar-width:thin]
                        "

                    >

                        {!loading && results.map(

                            (flight, index) => {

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

                                        id={`${listId}-${index}`}

                                        type="button"

                                        role="option"

                                        aria-selected={isActive}

                                        tabIndex={-1}

                                        onClick={() =>

                                            selectAircraft(flight)

                                        }

                                        onMouseEnter={() =>

                                            setActiveIndex(index)

                                        }

                                        className={`
                                            flex w-full
                                            items-center gap-3
                                            border-b border-slate-100
                                            px-3 py-3
                                            text-left
                                            transition-colors
                                            last:border-b-0
                                            ${
                                                isActive

                                                    ? "bg-blue-50"

                                                    : "bg-white hover:bg-slate-50"
                                            }
                                        `}

                                    >


                                        {/* AIRCRAFT ICON */}

                                        <span

                                            className="
                                                grid h-10 w-10
                                                shrink-0
                                                place-items-center
                                                rounded-md
                                                bg-blue-100
                                                text-[#164e9b]
                                            "

                                        >

                                            <AircraftIcon />

                                        </span>


                                        {/* AIRCRAFT IDENTITY */}

                                        <span

                                            className="
                                                min-w-0 flex-1
                                            "

                                        >

                                            <span

                                                className="
                                                    block truncate
                                                    text-sm
                                                    font-semibold
                                                    text-slate-800
                                                "

                                            >

                                                {flight.callsign?.trim() ||

                                                    flight.icao24.toUpperCase()}

                                            </span>


                                            <span

                                                className="
                                                    mt-1 block truncate
                                                    text-[11px]
                                                    text-slate-500
                                                "

                                            >

                                                {flight.originCountry ||

                                                    "Unknown country"}

                                                {" · "}

                                                {flight.icao24.toUpperCase()}

                                            </span>

                                        </span>


                                        {/* TELEMETRY */}

                                        <span

                                            className="
                                                shrink-0 text-right
                                            "

                                        >

                                            <span

                                                className="
                                                    block
                                                    text-xs font-semibold
                                                    tabular-nums
                                                    text-slate-700
                                                "

                                            >

                                                {speed !== null

                                                    ? `${speed} kt`

                                                    : "—"}

                                            </span>


                                            <span

                                                className="
                                                    mt-1 flex
                                                    items-center
                                                    justify-end gap-1
                                                    text-[10px]
                                                    text-slate-500
                                                "

                                            >

                                                <span

                                                    className={`
                                                        h-1.5 w-1.5
                                                        rounded-full
                                                        ${
                                                            flight.onGround

                                                                ? "bg-slate-400"

                                                                : "bg-blue-600"
                                                        }
                                                    `}

                                                />


                                                {flight.onGround

                                                    ? "On ground"

                                                    : "Airborne"}

                                            </span>

                                        </span>


                                        {/* SELECT INDICATOR */}

                                        <span

                                            className={`
                                                shrink-0
                                                ${
                                                    isActive

                                                        ? "text-blue-700"

                                                        : "text-slate-400"
                                                }
                                            `}

                                        >

                                            <ChevronIcon />

                                        </span>

                                    </button>

                                );

                            }

                        )}

                    </div>


                    {/* ================================= */}
                    {/* SEARCH FOOTER */}
                    {/* ================================= */}

                    <footer

                        className="
                            flex items-center gap-2
                            border-t border-slate-200
                            bg-slate-50
                            px-3 py-2.5
                            text-[10px]
                            text-slate-500
                        "

                    >

                        <span className="shrink-0">

                            <DatabaseIcon />

                        </span>

                        Latest global telemetry snapshot

                    </footer>

                </div>

            )}

        </div>

    );

}