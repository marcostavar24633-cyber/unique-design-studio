# Quality gates

Define acceptance criteria before implementation. Check git diff, targeted regression tests, full tests and build, browser tests for visual changes, mobile/tablet/desktop screenshots where applicable, keyboard and reduced-motion behavior, safe input validation and export compatibility. Measure generation latency, token usage, load time, FPS and memory when relevant; record environment and baseline. Report exact passed/failed/skipped counts from logs. Merge only with required checks and reviews. Verify deployed version separately. Mark unavailable checks explicitly.

When reporting an export feature, inspect the ordinary downloaded HTML as well as dedicated editor previews. Test the interaction itself with the network disabled when offline support is claimed. Record input conditions, fallback mode and renderer used.

For automatic camera framing, include a near or behind-camera deformed mesh with motion in the browser fixture. Verify its painted extent stays inside the canvas at mobile and desktop widths and after resizing. A visible canvas alone cannot confirm a visible subject.
