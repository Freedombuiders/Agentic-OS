---
version: 0.14.0
name: higgsfield-marketplace-cards
description: |
  Generate marketplace product image cards — upgraded with Cost-Saving Providers
  (default): Agent Built-in Nano Banana (`--provider builtin`, $0 / zero setup),
  ChatGPT Codex Image ($0 extra, crisp typography + exact product preservation),
  and Google Flow Nano Banana 3 (0 credits, bulk lifestyle/A+ modules), with
  Higgsfield `marketplace-cards` as optional fallback. Covers compliant main
  image, secondary product images, and A+ style content modules. Use when the
  user asks for marketplace listing images, product detail cards, secondary
  product images, product infographics, lifestyle listing shots, A+ style
  content, marketplace image sets, or sales-ready product visuals.
  NOT for generic brand product photography without marketplace/listing context
  (use higgsfield-product-photoshoot), video generation or UGC ads (use
  higgsfield-generate), or Soul Character training (use higgsfield-soul-id).
argument-hint: "[--provider auto|builtin|codex|flow|higgsfield] [--scope main|product-images|aplus|full-set] [prompt]"
allowed-tools: Bash
---

# Marketplace Cards

Create marketplace-ready product visuals with `higgsfield marketplace-cards create`.
The CLI first calls the backend enhancer, where marketplace rules and templates are kept private, then creates `nano_banana_2` jobs and prints result URLs.

## Bootstrap & Cost-Saving Local Providers (Default)

**DEFAULT COST-SAVING MODE:** Generate marketplace cards locally at **$0 extra cost** via `$HF_SKILLS_ROOT/scripts/hf_local_media.mjs` (`HF_SKILLS_ROOT="vendor/higgsfield-skills"`):

- **Instant zero-setup option inside Antigravity (`--provider builtin`, $0 / 0 credits):** Call `invoke_subagent(TypeName="image-generator", ...)` (powered by Nano Banana) directly with absolute product image paths (max 3 refs/call, fan out in parallel across `--scope` cards), then copy returned artifact files to your output folder.
- **`main_image`, `infographic`, `whats_in_box`, `aplus_features`, `aplus_ingredients`, `aplus_efficacy`, `aplus_how_to_use` (exact product + sharp callout text/badges via CLI):** → **ChatGPT Codex Image** (`--provider codex`, $0 extra):
  ```bash
  node "$HF_SKILLS_ROOT/scripts/hf_local_media.mjs" image --provider codex \
    --out ./card-main.png --aspect 1:1 --image ./product.png \
    --prompt "E-commerce marketplace compliant main product image on pure #FFFFFF white background, product centered filling 85% of frame, crisp soft contact shadow, preserving exact product details and label from attached image, zero watermarks."
  ```
- **`multi_angle`, `detail_shot`, `lifestyle`, `aplus_hero_banner`, `aplus_pain_points`, `aplus_endorsement` (fast 0-credit visual modules):** → **Google Flow · Nano Banana 3** (`--provider flow`, **0 credits**) or `--provider codex`:
  ```bash
  node "$HF_SKILLS_ROOT/scripts/hf_local_media.mjs" image --provider flow \
    --project "marketplace-cards" --out ./card-lifestyle.png --aspect 1:1 --ref ./product.png \
    --prompt "Bright e-commerce lifestyle product listing shot showing the exact attached product in real-world use..."
  ```
- When running on `builtin`, `codex`, or `flow`, generate each requested asset in the `--scope` bundle (e.g., `product-images` = 1 `main_image` + 5 secondary cards) into a clean local folder and deliver the local file paths with labels.

**Higgsfield CLI Fallback (only when user explicitly passes `--provider higgsfield`):**

1. If `higgsfield` is not on `$PATH`, install it by running the official installer with Bash: `curl -fsSL https://raw.githubusercontent.com/higgsfield-ai/cli/main/install.sh | sh`.
2. If `higgsfield account status` fails with authentication errors, ask the user to run `higgsfield auth login`.

## UX Rules

1. Respond in the user's language.
2. Ask at most one concise confirmation question before running.
3. Prefer a product image. If the user provides only text or a URL, proceed only when the product details are clear.
4. Do not write final image-generation prompts yourself. Backend enhancement owns that.
5. Final answer should contain only the ready image URLs and short labels.

## Scope Selection

Use `--scope` when the user asks for a common bundle:

| Scope | Creates |
|---|---|
| `main` | 1 marketplace main image |
| `product-images` | main image + 5 secondary images |
| `aplus` | main image + 7 A+ modules |
| `full-set` | main image + 5 secondary images + 7 A+ modules |

Use repeated `--asset` only for custom subsets:

- `main_image`
- `infographic`
- `multi_angle`
- `detail_shot`
- `lifestyle`
- `whats_in_box`
- `aplus_hero_banner`
- `aplus_pain_points`
- `aplus_features`
- `aplus_ingredients`
- `aplus_efficacy`
- `aplus_how_to_use`
- `aplus_endorsement`

## Command

Build and run one `higgsfield marketplace-cards create` command from the user's request.

For common bundles, use `--scope <main|product-images|aplus|full-set>`, `--prompt "<short product and listing intent>"`, optional repeated `--image <path-or-upload-id>`, and optional context flags: `--product_context`, `--brand_context`, `--category`, `--visual_style`.

Examples to mirror when choosing arguments:

- Product images: `higgsfield marketplace-cards create --scope product-images --prompt "sparkling peach lemonade can for marketplace listing" --image ./can.png --category "beverage"`
- Full set: `higgsfield marketplace-cards create --scope full-set --prompt "premium skincare serum, clean clinical marketplace visual system" --image ./serum.jpg --brand_context "minimal white and sage palette"`
- Custom subset: repeat `--asset`, for example `--asset main_image --asset infographic --asset lifestyle`.
- Existing completed main image job: use `--main-job <completed_main_job_id>` with the requested secondary or A+ `--asset` values.

## Delivery

Print URLs with labels:

```text
Marketplace cards ready:
- Main image: https://...
- Infographic: https://...
- Lifestyle: https://...
```

Avoid JSON, job IDs, internal model names, or enhanced prompt text unless the user explicitly asks.
