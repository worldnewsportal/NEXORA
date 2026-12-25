# Mobile Interaction Spec (Touch-first)

- Primary form factor: phone portrait (~360–430 CSS px wide), also landscape and tablets. Tailwind `md` = 768 px switches to three-column layout.
- **Viewport gestures**: one finger drag → orbit; pinch → zoom; two-finger drag → pan (OrbitControls touch mapping); single tap (≤ 9 px movement, ≤ 450 ms) → raycast select. Touch-action `none` on canvas prevents browser scroll/zoom hijacking.
- **Gizmo**: Selected object shows TransformControls; one-finger drag on gizmo axis moves/rotates/scales; two-finger drag anywhere cancels/detaches correctly and may also orbit camera (users can tap empty space to deselect).
- **Play gestures**: left virtual joystick (floating knob, 144 px pad, 44 px knob travel radius; 18% dead zone in InputManager); drag anywhere on the background to orbit camera; JUMP 64 px and RUN 48 px buttons; pause/exit top-left; health top-right; profiler toggle; controls flip sides when "Left-handed joystick" is enabled.
- **Panels**: bottom navigation uses `padding-bottom: env(safe-area-inset-bottom)`; top toolbar uses `env(safe-area-inset-top)`; sheets scroll internally and respect safe areas.
- **Orientation**: layout reflows; viewport resizes via ResizeObserver + `orientationchange`; Play camera aspect updates on resize.
- **Virtual keyboard**: project-name input uses `enterKeyHint="done"`; Enter submits; input font 16px equivalent? (currently text-sm 14px on project name — minor iOS zoom risk inside WKWebView; acceptable for Android target).
- **Performance hygiene**: pointer handlers use refs, no per-frame React state; only stats HUD updates every 500 ms; Play HUD every 120 ms.
- **Audio unlock**: audio is unlocked on first Play interaction (pause button, jump, shard pickup triggers unlock via pointer handlers); browsers require a user gesture before WebAudio — documented in `docs/gameplay/AUDIO.md`.
- **NOT TESTED**: multitouch conflicts on real devices, palm rejection, WebView text selection prevention, haptics (not implemented).
