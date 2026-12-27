# Changelog

## 0.2.0
- Paste CSV directly into either capture on desktop or mobile.
- Detect application, process ID and swap-chain columns and require one stream when multiple groups are present.
- Report rows excluded by group separately from invalid data.
- Tighten numeric validation and input-size limits; add five automated tests.
- Link source and feedback from the app.

## 0.1.0 — initial prototype
- Import CSV/TSV captures with column and unit selection.
- Compare two runs, with average FPS, 1% low, P99 and frame-budget metrics.
- Peak-preserving frame-time timeline, sample runs and JSON summary export.
- Unit tests, fixture files and basic static deployment workflow.
