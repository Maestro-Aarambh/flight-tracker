export interface AircraftMetadata {

    type: string;

    icaoType: string;

    manufacturer: string;

    registration: string;

    registeredOwner: string;

    registeredOwnerCountry: string;

}


export interface AircraftPhoto {

    url: string;

    photographer: string | null;

    sourceUrl: string;

    provider: "airport-data" | "planespotters";

}


export interface FlightAirport {

    name: string;

    iataCode: string;

    icaoCode: string;

    municipality: string;

    country: string;

    latitude: number;

    longitude: number;

}


export interface FlightRouteDetails {

    callsign: string;

    airline: string;

    origin: FlightAirport;

    destination: FlightAirport;

}


export interface AircraftDetails {

    icao24: string;

    aircraft: AircraftMetadata | null;

    photo: AircraftPhoto | null;

    route: FlightRouteDetails | null;

}