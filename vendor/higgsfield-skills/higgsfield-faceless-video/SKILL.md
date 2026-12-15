---
version: 0.14.0
name: higgsfield-faceless-video
description: |
  Create a finished faceless explainer, documentary, illustrated story or
  children's music video, or edit a previously created faceless video —
  upgraded with Cost-Saving Providers (default): Agent Built-in Nano Banana
  (`--provider builtin`, $0 / no API or Flow), ChatGPT Codex Image ($0), &
  Google Flow Nano Banana 3 (0 credits) for style keys/scene stills; Google
  Flow Video (Omni 1.2 Flash / Veo 3.1) for animated blocks; plus local macOS
  SVG caption burning (`burn_captions_svg.py`) and split-screen presenter
  compositing (`compose_split_presenter.sh`), with Higgsfield CLI as fallback.
  Use when: "make a faceless video", "create a narrated explainer", "make a
  children's song video", "edit this faceless video". NOT for: a single silent
  clip, ads or UGC, unrelated footage edits, or script-only requests.
argument-hint: "[topic or source] [--provider auto|builtin|flow|higgsfield] [duration] [language] [aspect ratio]"
allowed-tools: Bash
---

# Faceless video

Create one finished video with a consistent visual style and narration. For an illustrated explainer use deliberate, diagram-led scenes; for a story or documentary adapt the pacing and visuals to the brief. Do not treat an explainer as a request for rapid cuts. Preserve choices and assets supplied by the user.

Choose the requested mode before generating: illustrated explainers use `references/production.md`; fast-cut channel motion uses `references/channel-motion.md`; stills and picture stories use `references/picture-story.md`; a sung children's music video uses `references/song.md`; explicitly requested talking characters use `references/talking-characters.md`; a requested presenter overlay uses `references/presenter.md` alongside the motion workflow; edits to a previously generated video use `references/editing.md`. A request for background music alone is not a song request. Never infer a presenter from an incidental photo.

When the brief supplies `animation_mode`, treat `fully_animated` as motion and `scene_based` as stills without asking again. Resolve song intent from the complete brief, including topic and script; an explicitly sung children's video uses song mode even when a voice is supplied. Preserve the production mode when continuing or editing an existing video.

## Before spending credits (Cost-Saving Local Providers Default)

**DEFAULT COST-SAVING MODE:** Before spending Higgsfield credits, check the local provider router (`HF_SKILLS_ROOT="vendor/higgsfield-skills"`):

```bash
HF_SKILLS_ROOT="vendor/higgsfield-skills"
node "$HF_SKILLS_ROOT/scripts/hf_local_media.mjs" status
```

Unless the user explicitly passes `--provider higgsfield` (or needs Higgsfield-only presets/Sonilo music):
- **Style key & per-scene keyframes / illustrated stills:** Use **Agent Built-in Nano Banana** (`--provider builtin` via `invoke_subagent(TypeName="image-generator")`, $0 / parallel fan-out inside Antigravity without Flow or Codex), **ChatGPT Codex Image** (`--provider codex`, $0 extra — best CLI option for face/product/clean text), or **Google Flow · Nano Banana 3** (`--provider flow`, **0 credits** — best CLI option for illustrated/editorial B-roll).
- **Animated 8-second scene clips (with native synced speech OR silent B-roll):** Use **Google Flow Video** (`--provider flow --model "Omni 1.2 Flash"` or `"Veo 3.1"`, 8s @ 720p = 24 Flow credits) via `hf_local_media.mjs video --first-frame scene01.png ...`. Keep spoken lines to 18–24 English words (or 22–28 Vietnamese words) per 8s block, include `"No on-screen text, no captions, no subtitles."`, and verify speech with `whisper`.
- **Split-screen presenter mode:** Use `bash "$SKILL_DIR/scripts/compose_split_presenter.sh"` (top B-roll + SVG pill badge, bottom presenter).
- **Captions (macOS-safe, zero `libass`/`drawtext`/`PIL` needed):** Use `python3 "$SKILL_DIR/scripts/burn_captions_svg.py" --in nosub.mp4 --srt clean.srt --out final.mp4 --fontsize 54 --bottom 0.14`. Always deliver both `-nosub.mp4` and `-final.mp4`, plus a 3-frame `qc-final.jpg` visual check.

**Higgsfield CLI Mode (fallback when `--provider higgsfield` is requested):**

Resolve missing topic, approximate duration, aspect ratio, language, visual style, voice, music and subtitle choices. Never invent a preset or voice ID. Use `higgsfield preset list video-explainer --json` and `higgsfield voices list --json` for current choices, and resolve a selected preset with `higgsfield preset resolve video-explainer <id> --json`. Confirm photo roles before using reference images. Honor the requested duration; never silently round it up.

Find this skill's installed directory and retain its absolute path as `SKILL_DIR`. Keep all work in a persistent session directory, not the skill directory. Before generation verify `ffmpeg`, `ffprobe`, `python3`, `curl`, and `awk` (plus `higgsfield account status` and `higgsfield model get` only when running on Higgsfield). Estimate generation costs with `higgsfield generate cost` where supported; if an estimate is unavailable, disclose that before generation. If any required stage, model, dependency, or requested feature is unavailable, explain and stop before paid work. Do not call `explainer_video` or `video_explainer`.

Read `references/production.md` for the generation, assembly, QC, recovery and delivery procedure. For subtitles, read `references/captions.md` and check its dependencies before paid generation. Read `references/creative.md` for style, assets, long-form planning and review, `references/styles.md` for style guidance, and `references/prompts.md` when writing the scene plan. The executable helper `scripts/assemble_blocks.sh` assembles ordered video/audio pairs without changing speech speed; read its usage before running it. The previous skill name is supported for existing installations.
