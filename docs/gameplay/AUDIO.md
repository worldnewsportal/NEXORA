# Audio (Phase 6)

Status: implemented procedural WebAudio (`src/engine/audio/audioSystem.ts`), unit-tested for unavailable-environment safety, mixer clamping, injected-context unlock and source tracking; **no real audio output / device playback was listened to or tested**.

## `AudioSystem`

- Availability check at construction (`window.AudioContext`); optional injected context factory for tests.
- `unlock()` must be called from a user gesture; creates context + master/music/sfx gain graph, resumes if suspended. `suspend()` / `resume()` / `dispose()` (stops sources, closes context).
- Mixer: `setVolume('master'|'music'|'sfx', 0..1)` clamped, `setMuted(bool)`, status getter `{available, unlocked, muted, masterVolume, musicVolume, sfxVolume, activeSources}`.
- `playTone({frequency, endFrequency?, duration?, type?, volume?, bus?, position?})`: creates oscillator + gain envelope; optional HRTF-ish PannerNode (equalpower/inverse, refDistance 1.5, maxDistance 30) routed to sfx/music bus. No-op when locked/unavailable; all failures swallowed so audio never breaks gameplay. Sources tracked and cleaned on `ended`.
- `playBuffer(data, {bus?, volume?, loop?})`: decodes imported audio bytes via `decodeAudioData`, plays through gain → bus; returns `AudioBufferSourceNode|null`.
- `setListenerPosition([x,y,z])` updates AudioListener position smoothly.

## Play mode sounds

- Jump: triangle sweep 300→640 Hz via PlayerController script.
- Shard collect: triangle 660→1320 Hz; victory: sine 523→1046 Hz; caught: sawtooth 220→90 Hz; game over: square 180→60 Hz. Unlock happens from tap controls; on desktop first click/keydown? (only tap handlers call unlock; keyboard-only first input may stay silent until a button is tapped — known minor gap).

## Gaps
No audio asset drag-to-entity or spatial loop components in scene data yet; no music playlist; no volume sliders in Settings UI (API exists); autoplay policies require gesture (documented); no offline audio decode test.
