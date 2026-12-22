# F05 · Responsive hero art direction

The main AI composition uses the canonical `images.heroMobile` as a
single responsive picture candidate on viewports up to 700px (the AI
composition breakpoint). Desktop retains `images.hero` and both share the
author's ALT. No new image or design model calls are made. Legacy v1/v2
source keys are preserved: replacing the mobile crop updates the rendered
asset without invalidating the design geometry. Persisted AI snapshots
still omit duplicate image content; project JSON owns the image URLs.

Only a safe single URL is accepted in the picture source; an invalid mobile
source falls back to the original image. The local photo review measures
the selected resource and uses the mobile aspect ratio when specified (otherwise the mobile picture retains its natural ratio).
A distinct mobile/desktop raster each receives at most one bounded pixel sample across widths. External resources remain blocked in the review frame; no subject
recognition, rights verification or automatic crop changes are claimed.

The existing image-generation browser suite verifies real source selection
on export at 390/1440px and the seven local audit widths using synthetic
rasters, with no paid requests.
