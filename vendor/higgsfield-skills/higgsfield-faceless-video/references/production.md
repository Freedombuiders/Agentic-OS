# Production workflow

## Cost-Saving Local Path (Default: Codex Image + Google Flow MCP)

Use this path by default when `node vendor/higgsfield-skills/scripts/hf_local_media.mjs status` shows `codex` or `flow` available:

1. **Plan 8-second blocks** (3 blocks = 24s; N blocks = N × 8s). Keep each spoken block to **18–24 English words** (or **22–28 Vietnamese words**) so speech finishes cleanly inside `[6.5s, 7.8s]`.
2. **Generate style key & per-scene keyframes ($0):**
   - Agent Built-in Nano Banana (`--provider builtin`, inside Antigravity — zero external setup, parallel fan-out) → call `invoke_subagent(TypeName="image-generator", ...)` with style/character refs (max 3 refs/call), then `cp <returned_path> scene01.jpg`.
   - Exact face / product / typography (CLI) → `node "$HF_SKILLS_ROOT/scripts/hf_local_media.mjs" image --provider codex --out scene01.png --aspect 9:16 [--image ref.png] --prompt "..."`
   - Illustrated / editorial B-roll (CLI, 0 credits) → `node "$HF_SKILLS_ROOT/scripts/hf_local_media.mjs" image --provider flow --out scene01.png --aspect 9:16 --prompt "..."`
   - Visually inspect every keyframe before rendering video.
3. **Render 8-second video clips on Google Flow (`Omni 1.2 Flash` or `Veo 3.1`):**
   - `node "$HF_SKILLS_ROOT/scripts/hf_local_media.mjs" video --provider flow --model "Omni 1.2 Flash" --duration 8 --resolution 720p --aspect 9:16 --first-frame scene01.png --out clip01.mp4 --prompt "... VOICE LOCK: <canonical voice> ... No on-screen text, no captions, no subtitles."`
   - For split-screen presenter blocks, composite top B-roll + bottom talking presenter with `bash "$SKILL_DIR/scripts/compose_split_presenter.sh"`.
4. **Assemble, normalize (`-14 LUFS`), verify with `whisper`, and burn SVG captions:**
   - Concat & upscale to `1080×1920`, `30fps`, `loudnorm=I=-14:TP=-1.5:LRA=11` → save `*-nosub.mp4`.
   - Run `whisper *-nosub.mp4 --model base --output_format srt` to verify 100% word accuracy and exact cue timestamps.
   - Burn crisp captions with `python3 "$SKILL_DIR/scripts/burn_captions_svg.py" --in *-nosub.mp4 --srt clean.srt --out *-final.mp4 --fontsize 54 --bottom 0.14`.
   - Extract a 3-frame contact sheet (`qc-final.jpg`) and visually verify before delivery.

---

## Higgsfield CLI Path (Fallback when `--provider higgsfield` is requested)

1. For factual topics, research reliable sources and retain a short source list. For personal stories, use supplied facts. Plan one illustrated scene and one narration line per 10-second block; use a shorter final block when the requested duration is not a multiple of 10. Avoid cutting a sentence. For a final visual-only tail of at most three seconds, create silent audio and use `--last-visual-only`.
2. Create a style key with a supported image model. For a selected preset, resolve it via the CLI and follow the returned media contract. Reuse the style and any selected character consistently. Preserve the user's chosen aspect ratio. Check a first rendered clip before submitting the rest; inspect each result for visual and identity drift.
3. Select one voice and keep the exact `voice_id` and `voice_type` pair. For a full 10-second block, start with approximately 26–30 spoken words in one flowing line and use a consistent delivery cue and a nine-second time window, for example `[voice: warm, clear, lively conversational delivery, starts speaking immediately] [00:00-00:09] <spoken line>`. Keep the cue out of the authored caption text. This is a starting point, not proof of timing or wording: inspect the generated take and adjust its text for the selected voice and language. For a shorter final block, plan to its actual window. Inspect the current `seed_audio` schema, then use `higgsfield generate create seed_audio --prompt "<line>" --voice-id <id> --voice-type <type> --wait --json`. Download each completed take and, before generating video, run `bash "$SKILL_DIR/scripts/check_voice.sh" voice01.wav 10` (use the actual shorter window for a short final block). Each spoken take must end within [window−2.0, window−0.2] seconds; rewrite and regenerate a failing line, never speed up the audio. Allow at most three attempts per line, then report the timing failure without claiming a completed result. Keep each job ID, result URL, and block number as soon as returned.
4. Inspect the current `minimax_h3` schema. Submit a 10-second background for each block with the chosen aspect ratio and style reference when supported; pass the completed style image's job ID directly when the media parameter supports it. Wait for terminal results. Use the returned job output URL, never construct one. Generate speech separately and exclude spoken words from background prompts. Respect the live model schema rather than passing unavailable flags.
5. Download completed clips and voices to the working directory using ordered names such as `clip01.mp4` and `voice01.wav`. Confirm every file is nonempty and decodable. Assemble in order, for example:

```bash
bash "$SKILL_DIR/scripts/assemble_blocks.sh" --out final.mp4 \
  --last-seconds 5 clip01.mp4 voice01.wav clip02.mp4 voice02.wav
```

The example makes a 15-second video. Omit `--last-seconds` for full blocks. The script validates speech timing, duration, audio and decoding and writes an assembly receipt. For a requested music bed, inspect `sonilo_music`, generate one instrumental track with `higgsfield generate create sonilo_music --duration 40 --prompt "<music description>" --wait --json`, download it and pass it via `--music`; omit it when music is declined. If a gate fails, correct the input and rerun; do not bypass it or return loose clips as a completed video. Review the final video and audio for content, sync, framing and visual continuity.
6. If captions were requested, follow `references/captions.md`, inspect their timing and legibility, then use the captioned file as the deliverable.
7. To provide a hosted result when requested, run `higgsfield upload create final.mp4 --json` and use the returned confirmed URL; otherwise deliver the local file if the host supports it. Report actual duration, aspect, language, subtitle status and sources.

Resume from saved completed outputs. Poll running jobs with `higgsfield generate wait <job_id> --json`; do not submit duplicates while a job is running. Respect generation failures and refusals.
