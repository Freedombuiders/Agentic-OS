# Flow production reference

## Proven settings

- Flow URL: https://flow.google.com
- Format: vertical 9:16, 720p, 15 s, one output.
- A 15 s clip should contain no more than 25 Vietnamese words; 16–23 is safer.
- Download the original 720p file. Higher resolutions cost extra credits.
- Keep every shot locked-off and visually identical so crossfades are less visible.

## Prompt template

```text
Natural color, neutral white balance, realistic skin texture with visible pores, no filter, no glow, no skin smoothing, soft warm lamp light exactly like the approved start frame, shot on smartphone, vlog style. Locked-off static camera, vertical 9:16 medium shot from the waist up, same framing in every shot. Use the start frame for the face, hair, outfit, jewelry, desk and room; keep colors natural, not oversaturated.

The young woman sits behind the desk, looks straight into the camera lens and confides in the viewer like a close friend: calm gentle face, soft knowing smile, hands resting on the table with very small gestures, subtle head movement, natural blinking, accurate lip sync.

She speaks Vietnamese with a [REGION] accent, in a young, soft, warm female voice, slow heartfelt storytelling pace, clear and fluent, no stumbling, no hesitation, starting to speak right away. She says every word of this text exactly once, in this order, skipping nothing and repeating nothing: "[SCRIPT]"

No on-screen text, no subtitles, no background music, no sound effects, no camera movement, no cuts.
```

## Whisper checks

Per clip:

```bash
whisper-cli -m /path/to/ggml-large-v3-turbo-q5_0.bin \
  -f clip.wav -l vi -nt -np -bs 8 --prompt "expected segment"
```

Word timestamps:

```bash
whisper-cli -m /path/to/ggml-large-v3-turbo-q5_0.bin \
  -f final.wav -l vi -nt -np -bs 5 -ml 1 -sow -oj
```

Do not send the whole long script as the prompt if decoding fails. Whisper can hallucinate subscribe/channel phrases over quiet ambient tails; use waveform and silencedetect as the authority for the tail.

## Base assembly targets

- xfade/acrossfade: 0.25 s
- output: 1080×1920, 30 fps, H.264, yuv420p, faststart
- voice: loudnorm I=-16, TP=-1.5, LRA=11, 48 kHz
- end fade: video 0.4 s, audio 0.5 s
- keyframes: at least every 30 frames before HyperFrames to avoid sparse-keyframe warnings

## HyperFrames motion

- Gold: #FFD400
- Hook: 0–2.0 s
- Caption chunks: 2–4 words
- Keyword scale: 1 → 1.3 in about 0.14 s → 1 in about 0.20 s
- Real animal: start at first matching word; duration exactly 3.00 s; intro about 0.34 s; outro about 0.30 s
- Put media overlays on a higher track than captions only when they do not overlap spatially.

## Proven example

The validated example from 27/11/2026 is under:

`/Users/TEN-MAY-CUA-BAN/Github/freedom_os/output/genie-tuoi-dan-mau/`

Useful source files:

- `flow/prompts.md`
- `v2/align.py`
- `v2/build_base.py`
- `v2/make_comp.py`
- `v4-qc.md`

Treat it as a reference. Create a new project folder for every new episode; do not overwrite the example.
