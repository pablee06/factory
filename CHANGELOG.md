# Changelog

## 1.1.0
- Added BigModel / Zhipu CogVideoX-Flash as a fallback provider.
- Changed video generation from one combined prompt to one asynchronous job per storyboard scene.
- Added provider-aware status polling and per-scene progress in the dashboard.
- Updated setup documentation and removed old Replicate/Shotstack setup instructions.
- Kept legacy Agnes single-clip status polling for existing productions.

## Known incomplete work
- The generated scene clips are not yet assembled into a final MP4.
- Voice synthesis, music mixing and subtitle rendering are not yet implemented.
- A free cloud rendering worker is not included.
