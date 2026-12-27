# Contributing to FramePulse Lab

Thanks for helping improve frame-time analysis!

- **Bug reports:** include your browser/version, steps to reproduce, expected vs actual output, and a short anonymized CSV if you can share it. Remove usernames, paths, process IDs, or other identifying information.
- **Metric changes:** document the formula, add a hand-calculated test and specify the compatibility implications.
- **Changes:** keep the analyzer dependency-free unless a dependency has a compelling benefit. Preserve browser-local analysis, keyboard accessibility and mobile layout.
- **Testing:** run `npm test` and `npm run build` on Node.js 20 or later. Try the sample CSV files in the browser as a smoke test.

Small improvements and real benchmark compatibility reports are welcome. Contributions are licensed under the same MIT license as this project.
