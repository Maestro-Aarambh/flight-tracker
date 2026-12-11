# Airspace — Real-Time 3D Flight Tracker

Airspace is a real-time flight tracking application that visualizes global aircraft movements on an interactive 3D globe. Built using Next.js, TypeScript, Three.js and Redis, the application combines live aviation telemetry, geospatial indexing, efficient data ingestion and GPU-accelerated rendering to deliver an interactive flight monitoring experience.

Unlike applications that rely on simulated aircraft movements, Airspace processes real-world aviation telemetry through external flight data providers.

## Features

### Interactive 3D Visualization

- Interactive 3D globe with real-world map tiles.
- Real-time visualization of thousands of aircraft.
- GPU-accelerated aircraft rendering using Three.js.
- Aircraft orientation based on heading information.
- Interactive camera controls, zooming and globe navigation.
- Aircraft selection and detailed flight information.
- Viewport-based aircraft retrieval.

### Real-Time Flight Tracking

- Live aviation telemetry from the OpenSky Network.
- Background telemetry ingestion through an independent worker.
- Support for configurable telemetry providers.
- Aircraft position, altitude, velocity and heading information.
- Automatic flight data updates.
- Aircraft search using callsigns and available flight identifiers.
- Flight statistics and telemetry freshness monitoring.

### Data Management

- Redis-backed telemetry caching.
- Geospatial indexing for efficient location-based aircraft queries.
- Automatic expiration of stale flight snapshots.
- Persistent Redis storage.
- Atomic API credit-budget management.
- Configurable polling intervals and request timeouts.
- Rolling 24-hour API usage tracking.

### Reliability and Performance

- Separation of telemetry ingestion from user-facing API requests.
- Shared telemetry snapshots across concurrent users.
- Independent background processing.
- Runtime input validation.
- External API request timeout handling.
- Service health checks.
- Configurable CPU and rendering performance diagnostics.
- Automated API and browser testing.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript |
| 3D Visualization | Three.js, WebGL |
| Styling | Tailwind CSS |
| Backend | Next.js Route Handlers, Node.js |
| Database and Cache | Redis |
| Geospatial Queries | Redis GEO commands |
| Telemetry Ingestion | TypeScript, Node.js |
| Data Providers | OpenSky Network, ADSBLOL integration |
| Authentication | OAuth 2.0 for OpenSky API access |
| Validation | Zod |
| Testing | Playwright |
| Bundling | Turbopack, esbuild |
| Package Manager | pnpm |
| Version Control | Git, GitHub |

## System Architecture

Airspace separates aircraft data ingestion, data storage, API processing and visualization into independent responsibilities.

```mermaid
flowchart TD
    A[OpenSky Network] --> C[Telemetry Ingestion Worker]
    B[Optional Telemetry Provider] --> C
    C --> D[Data Normalization]
    D --> E[Redis Cache]
    D --> F[Redis Geospatial Index]
    C <--> G[API Credit Budget]

    E --> H[Next.js API Layer]
    F --> H
    G --- E

    H --> I[React Frontend]
    I --> J[Three.js Rendering Engine]
    J --> K[Interactive 3D Globe]

    L[User Search and Interaction] --> I
```

### Architecture Components

**Frontend**

The frontend provides the interactive 3D globe, aircraft visualization, search functionality and flight information. Three.js handles GPU-accelerated rendering, while React manages application state and user interactions.

**API Layer**

Next.js Route Handlers expose flight information, geospatial queries, search functionality, system statistics and service health information.

**Telemetry Ingestion Worker**

An independent background worker periodically retrieves real-world aviation telemetry, normalizes incoming data and updates Redis. The worker operates independently of frontend requests.

**Redis**

Redis acts as the central telemetry cache and geospatial index. It also maintains API usage records and automatically expires outdated flight snapshots.

## Telemetry Processing Pipeline

```mermaid
flowchart LR
    A[Check API Budget] --> B[Authenticate]
    B --> C[Fetch Live Telemetry]
    C --> D[Normalize Aircraft Data]
    D --> E[Update Redis]
    E --> F[Update Geospatial Index]
    F --> G[Serve API Requests]
    G --> H[Render Aircraft]
```

The ingestion worker retrieves telemetry at configurable intervals rather than requesting data from external providers every time a user interacts with the application.

This architecture reduces redundant external API requests and allows multiple users to consume a shared telemetry snapshot.

## Geospatial Indexing

Airspace uses Redis geospatial indexing to retrieve aircraft within geographical boundaries.

Rather than returning the entire global aircraft dataset for every viewport request, the application can query aircraft associated with the requested geographical area.

This approach helps reduce:

- Unnecessary network transfer.
- Client-side data processing.
- Rendering overhead.
- Repeated global dataset filtering.

Redis geospatial indexing is particularly useful when navigating between regional and global views of the globe.

## API Credit Management

External aviation telemetry APIs enforce request limits and credit-based usage restrictions.

Airspace implements a Redis-backed rolling credit-budget mechanism to manage external API consumption.

The mechanism includes:

- Rolling 24-hour usage tracking.
- Configurable provider-specific credit limits.
- Atomic credit reservation using Redis Lua scripts.
- Configurable request costs.
- Polling interval management.
- Persistent API usage records.
- Prevention of requests that exceed the configured local budget.

For example, the default OpenSky configuration uses:

| Parameter | Default configuration |
|---|---:|
| Polling interval | 120 seconds |
| Global request cost | 4 credits |
| Local daily credit budget | 3,000 credits |
| Flight snapshot TTL | 180 seconds |
| Request timeout | 30 seconds |

These are application-level configuration values and can be adjusted according to provider limits.

## API Reference

### Get Aircraft Data

```http
GET /api/flights
```

Returns available aircraft telemetry. Supports geographic filtering and selected-aircraft retrieval.

### Search Aircraft

```http
GET /api/flights/search?q=AFR
```

Searches available aircraft using the provided search query.

### Application Statistics

```http
GET /api/stats
```

Returns telemetry statistics, including aircraft counts, indexed aircraft and snapshot freshness information.

### Health Check

```http
GET /api/health
```

Returns application health information, including Redis connectivity.

## Performance and Engineering Results

The application has been tested using real-world aviation telemetry.

| Metric | Observed result |
|---|---:|
| Aircraft in a tested live snapshot | 12,253 |
| Geospatially indexed aircraft | 12,253 |
| Large-scale aircraft rendering | 10,000+ aircraft |
| Automated test suite | 21 passing tests |
| Optimized worker image size | 354 MB |
| Original worker image size | 1.25 GB |
| Worker image size reduction | Approximately 72% |

Performance measurements are based on observed development and testing sessions. Results may vary depending on hardware, network conditions, aircraft density and telemetry availability.

### Performance Optimization Techniques

- GPU-accelerated aircraft visualization.
- Viewport-based geospatial queries.
- Shared server-side telemetry caching.
- Separation of ingestion and rendering workloads.
- Reduced redundant external API calls.
- Efficient aircraft data retrieval.
- Optimized worker bundling using esbuild.
- Removal of unnecessary worker runtime dependencies.

## Getting Started

### Prerequisites

- Node.js compatible with the project's package configuration.
- pnpm.
- Redis.
- OpenSky Network API credentials.
- Internet connectivity for live telemetry and map tiles.

### Clone the Repository

```bash
git clone https://github.com/Maestro-Aarambh/flight-tracker.git

cd flight-tracker
```

### Install Dependencies

```bash
pnpm install
```

### Configure Environment Variables

Create a `.env.local` file in the project root.

```env
REDIS_URL=redis://localhost:6379

TELEMETRY_MODE=single
TELEMETRY_PRIMARY_PROVIDER=opensky

OPENSKY_ENABLED=true
OPENSKY_CLIENT_ID=your_client_id
OPENSKY_CLIENT_SECRET=your_client_secret

OPENSKY_POLL_INTERVAL_MS=120000
OPENSKY_REQUEST_TIMEOUT_MS=30000
OPENSKY_DAILY_CREDIT_BUDGET=3000
OPENSKY_GLOBAL_REQUEST_COST=4

ADSBLOL_ENABLED=false
ADSBLOL_API_KEY=
ADSBLOL_POLL_INTERVAL_MS=200000
ADSBLOL_REQUEST_TIMEOUT_MS=30000
ADSBLOL_DAILY_REQUEST_BUDGET=450

NEXT_PUBLIC_CARTO_API_KEY=your_carto_api_key
NEXT_PUBLIC_ENABLE_PERF_MONITOR=false
NEXT_PUBLIC_ENABLE_CPU_PROFILER=false
```

Keep private API credentials out of version control.

### Start Redis

Ensure a Redis instance is running and accessible using the configured `REDIS_URL`.

### Start the Ingestion Worker

```bash
pnpm exec tsx --env-file=.env.local worker/ingestion.ts
```

### Start the Development Server

Open a separate terminal and run:

```bash
pnpm dev
```

Open the application in your browser:

```
http://localhost:3000
```

The application will display aircraft once the ingestion worker successfully retrieves and processes telemetry.

## Testing

Airspace uses Playwright for automated application and API testing.

```bash
pnpm exec playwright test
```

Testing focuses on application functionality, API responses, aircraft search, telemetry availability and system reliability.

## Security and Reliability

- Server-side storage of private API credentials.
- OAuth-based authentication with the OpenSky Network.
- Environment-based application configuration.
- Request validation.
- Configurable external API timeouts.
- Atomic API budget accounting.
- Persistent Redis data.
- Independent service health checks.
- Automatic expiration of stale aircraft data.

## Engineering Challenges

### Handling Large Aircraft Datasets

Displaying thousands of aircraft simultaneously introduces significant rendering and data-processing challenges. Airspace addresses these through GPU-accelerated visualization, geospatial filtering and efficient data retrieval.

### Managing External API Limits

Continuous global aircraft monitoring can rapidly consume external API credits. The independent ingestion worker and rolling budget mechanism help maintain controlled API consumption.

### Separating Ingestion from User Requests

Fetching external telemetry directly for every frontend request would create unnecessary latency and duplicate requests. Airspace separates these responsibilities and serves user requests using cached telemetry.

### Maintaining Data Freshness

Aircraft positions change continuously. The application uses periodic ingestion, snapshot expiration and telemetry freshness monitoring to manage outdated information.

### Optimizing Runtime Resources

The ingestion worker is bundled independently using esbuild, reducing its runtime footprint and eliminating unnecessary application dependencies.

## Future Improvements

- Historical flight trajectory visualization.
- Aircraft movement interpolation.
- Airport information and flight route overlays.
- Advanced aircraft filtering.
- Improved multi-provider telemetry integration.
- Weather and airspace overlays.
- Historical telemetry analytics.
- Additional automated performance testing.

## Data Sources and Disclaimer

Airspace uses real-world aviation telemetry from the OpenSky Network and supports additional telemetry provider integration.

- [OpenSky Network](https://opensky-network.org/)
- [ADSBLOL](https://adsb.lol/)
- [CARTO](https://carto.com/)
- [OpenStreetMap](https://www.openstreetmap.org/)

Aircraft information depends on external provider availability, coverage, reporting delays and usage restrictions.

This project is intended for educational, visualization and software engineering purposes. It must not be used for operational aviation, navigation, air traffic control or safety-critical decision-making.

Use and redistribution of external telemetry and map data remain subject to the respective providers' terms and licensing requirements.

## Author

**Aarambh Vaish**

Computer Science and Engineering

- GitHub: [Maestro-Aarambh](https://github.com/Maestro-Aarambh)
- LinkedIn: [Aarambh Vaish](https://www.linkedin.com/in/aarambh-vaish-145817380/)

---

**Airspace — Exploring global aviation through real-time data, geospatial engineering and interactive 3D visualization.**