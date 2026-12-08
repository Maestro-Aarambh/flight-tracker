# Rendering Performance Benchmark

## Baseline v1

Environment:
- Next.js 16.5.0 production build
- Three.js and React Three Fiber
- Three-Globe H3 resolution 3
- GPU-instanced aircraft rendering
- Dead reckoning enabled
- Device pixel ratio: 1.25

## Regional View

Camera distance: 7.9
Aircraft count: 10

| Metric | Report 1 | Report 2 |
|---|---:|---:|
| FPS | 143.82 | 143.99 |
| Average frame interval (ms) | 6.95 | 6.95 |
| P95 frame interval (ms) | 7.30 | 7.50 |
| Maximum frame interval (ms) | 14.50 | 9.70 |
| Draw calls | 54 | 54 |
| Triangles | 113304 | 113304 |
| Geometries | 180 | 180 |
| Textures | 0 | 0 |
| Frame samples | 720 | 721 |

## Limitations

- Regional aircraft coverage only.
- Only 10 aircraft instances tested.
- GPU execution time not measured independently.
- Geographic LOD not implemented.
- Display refresh-rate limitation possible.
- Camera motion during sampling not recorded.