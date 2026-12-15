---
name: generate-images-from-prompts
description: Generate many image assets from a markdown prompt file. Use when the user provides a prompt file, prompts.md, visual plan, or markdown sections named like `## 1.png`, `## hero.jpg`, etc. and asks Codex to create all images, batch-generate images, spawn subagents for image generation, save outputs beside the prompt file or into a target folder, and verify the generated image files.
---

# Generate Images From Prompts

Use this skill to turn a markdown prompt file into project-local image files. The expected pattern is a file with one prompt section per asset, usually headed by an output filename such as `## 1.png -- Title` or `## hero.webp`.

## Core Workflow

1. Read the user's prompt file.
2. Run `scripts/prompt_image_plan.py <prompt-file> --json` to extract jobs.
3. Choose the output directory:
   - Use the user-provided destination if given.
   - Otherwise save beside the prompt file.
4. Use the `imagegen` skill for every image job.
   - Use built-in `image_gen` by default.
   - Do not use CLI fallback unless the user explicitly requests CLI/API/model controls.
   - Preserve the prompt's requested filename and visual constraints.
5. Spawn subagents for parallel generation when there are multiple jobs.
   - Assign exactly one output filename per subagent unless the job count is small and the user asks otherwise.
   - Tell each subagent it is not alone in the workspace and must not touch files outside its assigned output.
   - If the subagent limit is reached, start as many as possible, close completed agents, then spawn the remaining jobs.
6. After all agents finish, verify the files:
   `python3 <skill-dir>/scripts/prompt_image_plan.py <prompt-file> --verify --output-dir <output-dir>`
7. Report saved paths, dimensions, generation mode, and any text-rendering issues.

## Prompt Extraction Rules

Use the bundled script first. It recognizes markdown headings whose text contains an image filename ending in `.png`, `.jpg`, `.jpeg`, `.webp`, or `.gif`.

If the script finds no jobs, inspect the prompt file manually for another clear filename pattern. If filenames are missing and the user did not provide a naming convention, ask one concise question before generating.

## Subagent Prompt Template

Use this shape when assigning a job:

```text
Use the imagegen skill. You are one of several agents working in the same repo; do not modify or overwrite files outside your assigned output.

Task: read section `<heading>` from `<prompt-file>`, generate the image with the built-in image_gen path using that prompt, then move/copy the final generated image into `<absolute-output-path>`.

Preserve the requested text, aspect ratio, visual style, and constraints as much as possible. Report the final saved path, image dimensions, and any issue.
```

For Vietnamese or other non-English text, explicitly tell the worker to preserve diacritics and quote the important title/subtitle verbatim.

## File Handling

- Treat generated images as project-bound assets; never leave final outputs only under `$CODEX_HOME/generated_images`.
- Save final images to the requested filenames.
- Do not overwrite unrelated existing assets. If the user is clearly regenerating the prompt file's expected outputs, replacing those exact output filenames is allowed.
- Keep discarded variants out of the project unless the user asks to keep them.

## Verification

The verification script prints each expected output with status and dimensions. Use it after generation and before the final response. If a file is missing or unreadable, regenerate that specific job or report the blocker.

Text inside generated images can drift. When workers report issues like malformed diacritics, wrong casing, or extra prompt symbols, include that in the final response so the user can decide whether to iterate.