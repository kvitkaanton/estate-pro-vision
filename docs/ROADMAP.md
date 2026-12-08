# Roadmap

## v0.1 (this release)

Engine, demo project, mask-to-hotspot pipeline, unit schedule validation, kiosk mode, deep links,
headless smoke test.

## Next: first client project (v0.2)

- Arabic and right-to-left layout; all UI strings moved to a locale file.
- Floor plates from colour-coded plan masks (reuse the hotspot pipeline instead of drawing paths).
- 3ds Max camera rig script (36 cameras from one centre and radius).
- Verify `assign_id_colors.ms` and the `CMasking_WireColor` pass on a real scene; document quirks.
- Analytics events (GA4): building opened, unit viewed, enquiry sent, filters used.
- Unit card media: view from the unit (drone or render at floor height), link to the VR tour.

## Later

- Second orbit level per cluster (zoom into a neighbourhood with its own 36 frames).
- Day and dusk frame sets.
- CRM connectors for availability beyond CSV, on request per client.
- Offline kiosk package (PWA with cached frames).
- Admin interface for developers to edit availability and prices: the SaaS track, decide after
  two or three delivered projects.
- Optional real-time stage (WebGL or Unreal Pixel Streaming) behind the same data contract.
