# Cost-Saving Local Providers (Built-in Nano Banana + Codex Image + Google Flow MCP)

All 9 skills in this `higgsfield-skills` suite support **zero/low-cost image & video providers** BEFORE spending paid Higgsfield credits — including the **Agent Built-in Image Generator (`--provider builtin`, Antigravity `image-generator` subagent powered by Nano Banana)** and the local CLI router (`scripts/hf_local_media.mjs`):

| Task | Default Cost-Saving Provider | Cost | Exact Command / Invocation |
| :--- | :--- | :--- | :--- |
| **Instant images / multi-person portraits / lifestyle / thumbnails / mockups / keyframes (inside Antigravity — zero external setup)** | **Agent Built-in · Nano Banana** (`--provider builtin`) | **$0 / 0 credits** (no Flow browser, no Codex CLI, no API key) | Call `invoke_subagent(TypeName="image-generator", Role="...", Prompt="... reference paths ...")`, then `cp <returned_path> out.jpg` |
| **Photorealistic face / exact product / typography / thumbnails / marketplace cards / brand mockups (CLI / headless / batch)** | **ChatGPT Codex Image** (`gpt-6.1-sol`) | **$0 extra** (existing ChatGPT subscription) | `node "$HF_SKILLS_ROOT/scripts/hf_local_media.mjs" image --provider codex --out out.png --aspect 9:16 [--image ref.png ...] --prompt "..."` |
| **B-roll / cartoons / illustrations / bulk drafts / game art / textures / rapid variants** | **Google Flow · Nano Banana 3** | **0 Flow credits** | `node "$HF_SKILLS_ROOT/scripts/hf_local_media.mjs" image --provider flow --out out.png --aspect 9:16 [--ref ref.png ...] --prompt "..."` |
| **Video (UGC, explainer, I2V, T2V, talking presenter, ads)** | **Google Flow Video** (`Omni 1.2 Flash` or `Veo 3.1`) | Uses Flow plan (~3 cr/s @ 720p; 8s = 24 cr) | `node "$HF_SKILLS_ROOT/scripts/hf_local_media.mjs" video --provider flow --model "Omni 1.2 Flash" --duration 8 --resolution 720p --aspect 9:16 --first-frame key.png --out clip.mp4 --prompt "..."` |
| **Extend video clip** | **Google Flow Extend** | Uses Flow plan (~15 cr / 5s) | `node "$HF_SKILLS_ROOT/scripts/hf_local_media.mjs" extend --video clip.mp4 --duration 5 --out clip_ext.mp4 --prompt "..."` |
| **Higgsfield-only features** (`brain_activity` Virality Predictor, `multi_image_to_3d` GLB, `soul-id` training, `website deploy`, `seed_audio`, or explicit Seedance/Kling/Recraft SVG) | **Higgsfield CLI** (`higgsfield`) | Paid Higgsfield credits | Pass `--provider higgsfield` or call `higgsfield ...` directly |

## Locating the Router

```bash
HF_SKILLS_ROOT="vendor/higgsfield-skills"
ROUTER="$HF_SKILLS_ROOT/scripts/hf_local_media.mjs"
node "$ROUTER" status
```

## Using Agent Built-in Image Generation (`--provider builtin`)

When running in **Antigravity** (where the built-in `image-generator` subagent powered by **Nano Banana** is available), you can generate or edit images directly without launching Google Flow Chrome, Codex CLI, or any external API:

1. **Invoke `image-generator` directly** (can fan out in parallel for multi-variant sets, carousels, A+ cards, or scene keyframes):
   - Include absolute paths to any local reference images (e.g. AIOS KOL AI `data/cast/<id>/<file>.png`, product photos, logos) right in the prompt brief.
   - Specify target aspect ratio (`3:4` for `4:5` vertical posts, `9:16` for Reels/TikTok/Shorts, `16:9` for YouTube/banners, `1:1` for marketplace cards).
2. **4+ references (3-image per-call cap):** `image-generator` accepts up to **3 reference images per call**. For 4+ people/objects (e.g. a 4-person family or 3 people + product), generate the base scene with the 3 primary references first, then run a 2nd refinement pass passing the generated image + the remaining reference image(s).
3. **Save to target path:** `image-generator` writes `.jpg` files into the conversation artifact directory and replies with the saved path. Copy to the requested output path (`cp <returned_path> <out_path>`) and inspect visually with `read_file` before delivering.
4. **Combine with Flow Video:** Use `builtin` to generate `$0` keyframes fast, then pass them via `--first-frame` to `hf_local_media.mjs video --provider flow` when animating into video.

## Hard Rules (Learned in Production)

1. **Always prefer cost-saving providers (`--provider auto` or `--provider builtin`):**
   - `builtin` (Antigravity `image-generator`, Nano Banana): $0 / 0 credits, zero external dependencies — ideal when running inside Antigravity and the user asks to generate images directly, or when Codex/Flow are unavailable.
   - `codex` ($0 extra via ChatGPT subscription): best CLI option for exact product labels, crisp baked typography, and headless/scripted pipelines.
   - `flow` (Google Flow Nano Banana 3, 0 credits): best CLI option for bulk B-roll/illustrations/textures or when reusing Flow `asset:<Name>` characters.
   - `video`: uses `flow` (`Omni 1.2 Flash` by default, or `--model "Veo 3.1"`).
   - Never spend Higgsfield credits for standard image/video generation unless the user explicitly asks for Higgsfield (`--provider higgsfield`) or a Higgsfield-exclusive tool.
2. **Flow Composer Constraint (NEVER combine in one call):**
   - Google Flow accepts **EITHER** `--first-frame` / `--last-frame` **OR** `--ref` (including Flow characters like `--ref "asset:Chloe"`), NEVER both in the same video call.
   - Selling a real physical product? Generate pixel-exact keyframes with **Codex Image** (`--provider codex --image face.png --image product.png`), then animate with **Flow Video** (`--first-frame key.png`) + canonical `VOICE LOCK` prompt.
   - Need Flow's saved character voice lock? Use `--ref "asset:<CharacterName>"` without `--first-frame`.
3. **8-second sweet spot & credit cap:**
   - `Omni 1.2 Flash` at `720p` is 24 credits for 8s (passes Flow's default `max_credits=25`). For 10s clips (30 credits), `hf_local_media.mjs` automatically raises `--max-credits` safely.
4. **No burned AI text in video:**
   - Always include `"No on-screen text, no captions, no subtitles."` in video prompts, verify actual audio with `whisper`, and burn crisp TikTok-safe captions locally with `scripts/burn_captions_svg.py` (uses `rsvg-convert` + FFmpeg overlay — works on macOS without `libass`/`drawtext`/`PIL`).
