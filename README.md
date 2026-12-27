# FramePulse Lab

[Try the public demo](https://framepulse-lab.rosy-cocoa-3298.chatgpt.site) · [Report a bug or suggest a feature](https://github.com/Dudix16/framepulse-lab/issues) · [Help validate CSV imports](https://github.com/Dudix16/framepulse-lab/issues/1)

FramePulse Lab is a small, dependency-free frame-time analyzer for gamers, benchmarkers and hardware reviewers. Compare two per-frame CSV captures without sending the data to a server. A high average FPS can hide long individual frames; this tool makes that tradeoff visible.

**Status:** v0.2.0, early prototype. No independent adoption or hardware compatibility claims have been established. The built-in datasets are deterministic, synthetic examples.

## Try in your browser

1. Open the public demo; no account or installation is required.
2. Start with **Load sample runs** to explore the tradeoff between average FPS and frame pacing, or import/paste your own per-frame CSV.
3. If you have a real capture, please help with the [compatibility validation issue](https://github.com/Dudix16/framepulse-lab/issues/1). Only share anonymized sample data when you have permission to do so.


## Run locally

Open `src/index.html` in a recent browser (no installation or network needed). To try it from a phone, use a hosted static copy or open the HTML files in a browser that permits local scripts. To host using GitHub Pages, publish the `src/` directory via a static deployment workflow or copy its four files to your static site's root.

With Node.js 20+ (optional, for building and testing):

```sh
npm test
npm run build
```

The build copies four static files to `dist/`. No third-party dependencies, build downloads, tracking scripts, or API credentials are required.

## Use

1. Collect a per-frame CSV capture using your preferred benchmark tool. Use one game and one swap chain per analysis.
2. Select baseline A, and optionally comparison B. Choose the CSV file, or expand **Paste CSV instead**, paste the data, and click **Load pasted CSV**.
3. Verify the column and unit. If multiple process/swap-chain groups are detected, choose one group explicitly. Click **Analyze column**. Known column names (for example `MsBetweenPresents`, `FrameTimeMs`, `FrameTime`, `FrameTimeUs`, `FPS`) are suggested. Verify the tool's actual units; custom headers require manual selection.
4. Choose target FPS. Inspect the metrics and timelines. Export a JSON report for each run to share the measurements without the raw capture. Reports include the source filename, so inspect it before sharing.

Examples: `examples/baseline.csv` and `examples/comparison.csv` contain synthetic per-frame samples, not hardware results. `examples/multi-stream.csv` is a synthetic multi-process/swap-chain fixture.

### Input format and limits

CSV with a header, comma, semicolon or tab delimiters. Quoted fields and decimal commas in non-comma-delimited files are supported. Each data row represents exactly one frame. Invalid, blank, non-positive, non-finite or out-of-range values are skipped and counted. Supported frame times range from 0.000001 ms to 3,600,000 ms; numeric cells must be decimal or scientific notation. Input is limited to 20 MiB and 500,000 data rows. Units: milliseconds, microseconds, seconds or instantaneous per-frame FPS. Periodic FPS averages are **not** per-frame observations and should not be used. Recognized application/process name, PID and swap-chain identifier headers are grouped together. Multiple recognized groups require explicit selection; excluded rows are counted separately from invalid rows. The selector supports up to 1,000 groups. Pre-filter captures that exceed this limit or use unrecognized stream identifiers. This header detection is not a claim of full compatibility with a specific capture tool.

### Metric definitions

- **Average FPS:** 1000 / mean frame duration in milliseconds, equivalent to total frames divided by total observed duration.
- **1% low FPS:** 1000 / mean duration of the slowest ceil(1% of frames). Other benchmark tools may use different definitions.
- **P99:** linearly interpolated 99th percentile frame time, in milliseconds.
- **Slow frames:** count/rate of frames strictly above twice the selected target frame budget (1000 / target FPS). A deliberately simple heuristic; not a diagnostic of hardware bottlenecks.
- **Within budget:** percent of frames at or below 1000 / target FPS.
- **Timeline:** normalized progress through each capture, rather than synchronized wall clock; for dense data, each bucket retains the longest frame.

For meaningful comparisons, repeat the same scene under the same test conditions. Fine-grained stutter analysis is affected by capture quality, loading screens, frame generation, measurement method, and sample size. Extremely small samples produce unstable tail metrics.

## Privacy and limitations

Analysis happens in browser memory. The analyzer has no backend services, telemetry, accounts, or persistence and makes no data-upload requests. Source and feedback links open GitHub only when clicked. Closing the page loses the loaded captures. Exported JSON excludes raw frame values and group identifier values but contains capture names, selected column names, metrics and exclusion counts. Inspect it before sharing. The app does not directly monitor hardware, record gameplay or recommend an unsafe system adjustment.

## Roadmap

- Test real, anonymized captures exported from several benchmark tools and add fixtures with permission.
- Validate definitions against published benchmark methodologies; add explicit alternative 1% low definitions if needed.
- Validate process/swap-chain grouping against real capture formats, including unusual headers.
- Add capture interval selection, chart inspection and histogram views.
- Improve screen reader feedback and add cross-browser regression tests.
- Consider a small Python CLI once the browser analysis workflow is validated.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Please report actual observations, not synthetic stars or fabricated usage. The project is intended to earn adoption through useful features and transparent maintenance.

## License

MIT, see [LICENSE](LICENSE).
