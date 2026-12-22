# Local full-page preview evidence (K01/L01)

The interactive AI critic still receives two viewport-sized PNGs. For local QA,
`captureAiPreview(rendered, {fullPage: true})` adds desktop (1440 × 900 viewport)
and mobile (390 × 844 viewport) document captures with per-device `coverage`.
This mode does not request a model or change the critic's token budget.

- Full-page capture requires no horizontal overflow, a document height no greater
  than 12,000 CSS pixels and at most 12 million pixels per image (DPR 1).
- Otherwise a viewport PNG is returned, explicitly marked `viewport` with
  `horizontal-overflow` or `capture-limit`. A full-page size mismatch is
  marked `unverified`, never reported as complete evidence.
- Section capture and full-page capture are mutually exclusive. Existing
  viewport/section review behavior is unchanged.
- JavaScript, external network requests and motion remain disabled. Consequently
  these screenshots cannot establish live photo loading, animation quality,
  working interactions or aesthetic originality.

The Chromium regression suite writes the synthetic fixture PNGs and a
coverage manifest (dimensions and SHA-256 per PNG) to
`artifacts/spatial-depth/local-full-page/`. They are collected by the existing
CI artifact upload. The fixture verifies the capture mechanism, not the
originality of real AI-generated websites.

Run with an installed Playwright Chromium:
`UDS_BROWSER_MOTION_TEST=1 node --test tests/preview-motion-browser.test.mjs`.
