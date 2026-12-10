"use client";

import {
    useEffect,
    useMemo,
    useRef,
} from "react";

import { useFrame } from "@react-three/fiber";

import {
    BufferGeometry,
    Line as ThreeLine,
    LineSegments,
    LineBasicMaterial,
    LineDashedMaterial,
    MathUtils,
    Vector3,
} from "three";

import { EARTH_RADIUS } from "@/lib/geo";

import type { Flight } from "@/lib/flight";

import type {
    FlightRouteDetails,
} from "@/lib/aircraft-details";


// CONFIGURATION

const ROUTE_COLOR = "#d97706";

const AIRPORT_COLOR = "#262626";

const ROUTE_RADIUS = EARTH_RADIUS + 0.001;

const AIRPORT_RADIUS = 0.0015;

const MAX_HISTORY_POINTS = 180;

const MAX_OBSERVATION_GAP_SECONDS = 300;


interface FlightRouteProps {

    flight: Flight;

    route: FlightRouteDetails | null;

}


interface TrajectoryPoint {

    latitude: number;

    longitude: number;

    timestamp: number;

}


// GEOGRAPHICAL CONVERSION

function toUnitVector(
    latitude: number,
    longitude: number
): Vector3 {

    const lat = MathUtils.degToRad(latitude);

    const lon = MathUtils.degToRad(longitude);

    return new Vector3(
        Math.cos(lat) * Math.sin(lon),
        Math.sin(lat),
        Math.cos(lat) * Math.cos(lon)
    );

}


// GREAT-CIRCLE INTERPOLATION

function generateArc(
    startLatitude: number,
    startLongitude: number,
    endLatitude: number,
    endLongitude: number
): Vector3[] {

    const start = toUnitVector(
        startLatitude,
        startLongitude
    );

    const end = toUnitVector(
        endLatitude,
        endLongitude
    );

    const dot = MathUtils.clamp(
        start.dot(end),
        -1,
        1
    );

    const angle = Math.acos(dot);

    if (angle < 0.000001) {

        return [
            start.clone().multiplyScalar(ROUTE_RADIUS),
            end.clone().multiplyScalar(ROUTE_RADIUS),
        ];

    }

    const axis = new Vector3()
        .crossVectors(start, end);

    // Handle nearly antipodal positions.

    if (axis.lengthSq() < 1e-12) {

        axis.crossVectors(
            start,
            Math.abs(start.y) < 0.9
                ? new Vector3(0, 1, 0)
                : new Vector3(1, 0, 0)
        );

    }

    axis.normalize();

    const segments = Math.max(
        2,
        Math.ceil(angle / 0.005)
    );

    const points: Vector3[] = [];

    for (let i = 0; i <= segments; i++) {

        points.push(

            start.clone()
                .applyAxisAngle(
                    axis,
                    angle * (i / segments)
                )
                .multiplyScalar(ROUTE_RADIUS)

        );

    }

    points[points.length - 1] =
        end.clone().multiplyScalar(ROUTE_RADIUS);

    return points;

}


// UPDATE LINE GEOMETRY

function replaceGeometry(
    line: ThreeLine | LineSegments,
    points: Vector3[]
) {

    const previousGeometry = line.geometry;

    line.geometry = new BufferGeometry()
        .setFromPoints(points);

    previousGeometry.dispose();

    line.computeLineDistances();

}


// AIRPORT MARKER

function AirportMarker({

    latitude,

    longitude,

}: {

    latitude: number;

    longitude: number;

}) {

    const position = useMemo(

        () => toUnitVector(
            latitude,
            longitude
        ).multiplyScalar(ROUTE_RADIUS),

        [latitude, longitude]

    );

    return (

        <mesh position={position}>

            <sphereGeometry
                args={[AIRPORT_RADIUS, 16, 16]}
            />

            <meshBasicMaterial
                color={AIRPORT_COLOR}
                toneMapped={false}
            />

        </mesh>

    );

}


// MAIN COMPONENT

export default function FlightRoute({

    flight,

    route,

}: FlightRouteProps) {


    // OBSERVED AIRCRAFT HISTORY

    const historyRef = useRef<TrajectoryPoint[]>([]);

    const lastTimestampRef =
        useRef<number>(-Infinity);

    const lastRouteRef =
        useRef<FlightRouteDetails | null>(null);


    // SOLID OBSERVED TRAJECTORY

    const trajectoryLine = useMemo(() => {

        const geometry = new BufferGeometry();

        const material = new LineBasicMaterial({

            color: ROUTE_COLOR,

            transparent: true,

            opacity: 1,

            depthTest: true,

            depthWrite: false,

            toneMapped: false,

        });

        const line = new LineSegments(
            geometry,
            material
        );

        line.visible = false;

        return line;

    }, []);


    // DASHED REMAINING ROUTE

    const remainingLine = useMemo(() => {

        const geometry = new BufferGeometry();

        const material = new LineDashedMaterial({

            color: ROUTE_COLOR,

            dashSize: 0.008,

            gapSize: 0.005,

            transparent: true,

            opacity: 0.85,

            depthTest: true,

            depthWrite: false,

            toneMapped: false,

        });

        const line = new ThreeLine(
            geometry,
            material
        );

        line.visible = false;

        return line;

    }, []);


    // UPDATE TRAJECTORY AND REMAINING ROUTE

    useFrame(() => {

        const history = historyRef.current;

        const timestamp = flight.timePosition;

        let observationChanged = false;


        // ONLY RECORD NEW ACTUAL OBSERVATIONS

        if (

            timestamp !== null &&

            Number.isFinite(timestamp) &&

            Number.isFinite(flight.latitude) &&

            Number.isFinite(flight.longitude) &&

            timestamp > lastTimestampRef.current

        ) {

            history.push({

                latitude: flight.latitude,

                longitude: flight.longitude,

                timestamp,

            });

            lastTimestampRef.current = timestamp;

            observationChanged = true;


            // LIMIT MEMORY USAGE

            if (history.length > MAX_HISTORY_POINTS) {

                history.splice(
                    0,
                    history.length - MAX_HISTORY_POINTS
                );

            }

        }


        // UPDATE SOLID TRAJECTORY

        if (observationChanged) {

            const trajectoryPoints: Vector3[] = [];

            for (let i = 1; i < history.length; i++) {

                const previous = history[i - 1];

                const current = history[i];

                const observationGap =
                    current.timestamp -
                    previous.timestamp;


                // DO NOT CONNECT LARGE TELEMETRY GAPS

                if (
                    observationGap >
                    MAX_OBSERVATION_GAP_SECONDS
                ) {

                    continue;

                }

                const arc = generateArc(

                    previous.latitude,

                    previous.longitude,

                    current.latitude,

                    current.longitude

                );


                // WRITE INDEPENDENT LINE SEGMENTS

                for (let j = 1; j < arc.length; j++) {

                    trajectoryPoints.push(
                        arc[j - 1],
                        arc[j]
                    );

                }

            }

            replaceGeometry(
                trajectoryLine,
                trajectoryPoints
            );

            trajectoryLine.visible =
                trajectoryPoints.length > 0;

        }


        // UPDATE REMAINING ESTIMATED ROUTE

        const routeChanged =
            route !== lastRouteRef.current;

        if (!route) {

            remainingLine.visible = false;

            lastRouteRef.current = null;

            return;

        }

        if (
            observationChanged ||
            routeChanged ||
            !remainingLine.visible
        ) {

            const latestObservation =
                history[history.length - 1];

            const currentLatitude =
                latestObservation?.latitude ??
                flight.latitude;

            const currentLongitude =
                latestObservation?.longitude ??
                flight.longitude;


            const remainingPoints = generateArc(

                currentLatitude,

                currentLongitude,

                route.destination.latitude,

                route.destination.longitude

            );

            replaceGeometry(
                remainingLine,
                remainingPoints
            );

            remainingLine.visible = true;

            lastRouteRef.current = route;

        }

    });


    // CLEANUP

    useEffect(() => {

        return () => {

            trajectoryLine.geometry.dispose();

            trajectoryLine.material.dispose();

            remainingLine.geometry.dispose();

            remainingLine.material.dispose();

        };

    }, [trajectoryLine, remainingLine]);


    return (

        <>

            {/* ACTUAL OBSERVED TRAJECTORY */}

            <primitive object={trajectoryLine} />


            {/* ESTIMATED REMAINING ROUTE */}

            <primitive object={remainingLine} />


            {/* AIRPORT MARKERS */}

            {route && (

                <>

                    <AirportMarker

                        latitude={
                            route.origin.latitude
                        }

                        longitude={
                            route.origin.longitude
                        }

                    />

                    <AirportMarker

                        latitude={
                            route.destination.latitude
                        }

                        longitude={
                            route.destination.longitude
                        }

                    />

                </>

            )}

        </>

    );

}