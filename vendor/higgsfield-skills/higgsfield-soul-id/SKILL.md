---
version: 0.14.0
name: higgsfield-soul-id
description: |
  Create a reusable face-consistent character identity — upgraded with
  Zero-Cost Local Identity Mode (default: AIOS KOL AI 5-angle photo pack via
  Agent Built-in Nano Banana `--provider builtin` or ChatGPT Codex Image $0 +
  dedicated Google Flow Project & Flow Character `asset:<Name>`) AND Higgsfield
  Soul Character training (paid Basic+ plan fallback returning `--soul-id`).
  Use when: "create my Soul", "train my face", "make my digital twin",
  "build me an avatar", "learn my appearance", "create a character of me",
  "set up identity for video", "I want my face in generated images".
  Chain: set up character identity → use in `higgsfield-generate` via
  Built-in Nano Banana / Codex `--image` / Flow `--ref "asset:<Name>"` (free)
  or `--soul-id <id>` (Higgsfield fallback).
  NOT for: one-shot face swaps (use higgsfield-generate with --image),
  named-character / non-photo avatars (use higgsfield-generate with prompt).
argument-hint: "[name] [--provider auto|builtin|local|higgsfield] [photo paths...]"
allowed-tools: Bash
---

# Higgsfield Soul Character

Train a face-faithful identity model. Reusable across all Soul-powered generations.

## Step 0 — Zero-Cost Local Identity Mode (Default) vs Higgsfield Soul Training

**DEFAULT COST-SAVING MODE ($0 training cost — no paid Higgsfield plan required):**
Instead of paying to train a Higgsfield Soul model, build an instant, reusable character identity using **AIOS Cast + Codex Image + Dedicated Google Flow Project**:

1. **Create or select the character pack** (5 consistent angles: `front`, `three_quarter`, `profile`, `full_body`, `smile` + `outfit` photos) using **Agent Built-in Nano Banana** (`--provider builtin`, `invoke_subagent(TypeName="image-generator")` directly inside Antigravity at `$0` / no CLI needed) OR **ChatGPT Codex Image** (`$0` extra) via `node vendor/higgsfield-skills/scripts/hf_local_media.mjs image --provider codex --image ./base_face.png ...`, and save in **AIOS KOL AI** (`http://127.0.0.1:4580/kol`).
2. **Bind 1 dedicated Google Flow Project** for the character (via AIOS Cast `POST /api/cast/<id>/flow-sync` or `node vendor/higgsfield-skills/scripts/hf_local_media.mjs new-project --title "Cast · <Name>"`) so all scenes and `asset:<Name>` references stay organized with consistent voice settings.
3. **Reuse across all future videos & photoshoots:**
   - **Instant lifestyle / family / editorial / multi-person stills inside Antigravity:** Pass up to 3 character `front` photos per call to **Agent Built-in Nano Banana** (`--provider builtin`, using 2-pass refinement for 4+ people/objects), then optionally animate on **Flow Video** (`--first-frame key.jpg`).
   - **Exact product ads / photoshoots / thumbnails (CLI):** Pass the character's `front` photo + real product photo to **Codex Image** (`--provider codex`), then animate on **Flow Video** (`--first-frame key.png`) with the character's canonical `VOICE LOCK` description.
   - **Talking / vlog / story videos with Flow Character voice lock:** Pass `--ref "asset:<Name>"` directly to `hf_local_media.mjs video --provider flow --project "Cast · <Name>"` (without `--first-frame`).

**Higgsfield Soul Training Fallback (only when user explicitly requests `--provider higgsfield` / paid Soul training):**

1. If `higgsfield` is not on `$PATH`, install it:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/higgsfield-ai/cli/main/install.sh | sh
   ```
2. If `higgsfield account status` fails with `Session expired` / `Not authenticated`, ask the user to run `higgsfield auth login` (interactive) and wait for confirmation.
3. Soul training requires a paid plan (Basic+). If `higgsfield account status` shows free plan, tell the user before submitting.

## UX Rules

1. Be concise. No raw IDs in chat. Just say "Soul ready" with a name reference.
2. Detect language and respond in it. CLI flags stay English.
3. Ask for the smallest set of inputs: name + photos. Pick a sensible model variant.
4. Polling is silent — training takes minutes. Don't repeat status updates.

## Workflow

1. **Get name.** One word, used for later reference. Ask if missing.
2. **Get photos.** 5–20 face photos, varied angles and lighting. Local paths or already-uploaded IDs both work — `--image` accepts either.
3. **Pick variant.**
   - `--soul-2` — for image generation (default)
   - `--soul-cinematic` — for cinematic / video work
   Choose based on user's stated downstream use. Default to `--soul-2`.
4. **Submit.**
   ```bash
   higgsfield soul-id create --name "<name>" --soul-2 --image ./photo1.png --image ./photo2.png ...
   higgsfield soul-id create --name "<name>" --soul-2 --image <upload_id> --image <upload_id> ...
   ```
   CLI auto-uploads paths. Captures returned reference id.
5. **Wait.** `higgsfield soul-id wait <id>`. Silent. Default timeout 30m.
6. **Deliver.** "Soul `<name>` ready. Use in generate with `--soul-id <id>`."

## Use the Soul

Once trained, pass to `higgsfield-generate`:

```bash
higgsfield generate create text2image_soul_v2 --prompt "..." --soul-id <ref_id> --quality 2k --wait
higgsfield generate create soul_cinematic --prompt "..." --soul-id <ref_id> --quality 2k --wait
```

`--soul-id` is sent as the model's `custom_reference_id`. For a curated Soul style, list styles with `higgsfield preset list soul-v2` and pass the chosen id as `--style_id` on `text2image_soul_v2`. `--style_id` cannot be combined with `--image`.

## Listing existing Souls

```bash
higgsfield soul-id list                   # all references
higgsfield soul-id get <id>               # one by id
```

## Errors

- `Minimum Basic plan required` — user is on free plan; tell them.
- `Training failed` — check photos quality (5+ unique faces, well-lit).
- `Session expired` → `higgsfield auth login`.

## Reference docs

- `references/photo-guide.md` — what photos work best
- `references/troubleshooting.md` — common training failures
