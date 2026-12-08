import { useEffect } from "react";
import { OrbitControls } from "@react-three/drei";

import Earth from "./Earth";
import { useFlights } from "@/hooks/useFlights";
import AircraftLayer from "./AircraftLayer";
import { Suspense } from "react";
export default function GlobeScene() {
    const {
        flights,
        snapshotTime,
        loading,
        error,
    } = useFlights({
        longitude: 81,
        latitude: 28.5,
        widthKm: 700,
        heightKm: 600,
    });

    useEffect(() => {
        console.log("Flight snapshot:", snapshotTime);
        console.log("Aircraft count:", flights.length);
        console.log("Loading:", loading);
        console.log("Error:", error);

        console.table(
            flights.map((flight) => ({
                icao24: flight.icao24,
                callsign: flight.callsign,
                latitude: flight.latitude,
                longitude: flight.longitude,
                altitude: flight.baroAltitudeMeters,
            }))
        );
    }, [flights, snapshotTime, loading, error]);

    return (
        <>
            <color attach="background" args={["#030407"]} />

            <ambientLight intensity={1.2} />

            <directionalLight
                position={[10, 10, 10]}
                intensity={1.5}
            />

            <Earth />
<Suspense fallback={null}>
    <AircraftLayer flights={flights} />
</Suspense>
            <OrbitControls
                enablePan={false}
                enableZoom={true}
                enableRotate={true}
                enableDamping={true}
                dampingFactor={0.08}
                minDistance={5.5}
                maxDistance={30}
            />
        </>
    );
}