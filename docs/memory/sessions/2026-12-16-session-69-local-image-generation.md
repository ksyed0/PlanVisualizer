# Session 69 — US-0299 Agent Image Generation, Local First

**Date:** 2026-12-16
**Branch:** `feature/US-0299-local-image-generation`

## What Shipped

- `generate_image` MCP tool (`tools/image-mcp-server.js`, logic in `tools/lib/image-gen.js`): local OpenAI-compatible endpoint first, Gemini/OpenAI fallback, keys from env only.
- Install-time setup (`tools/setup-image-gen.js`, `tools/lib/image-setup.js`, `npm run image:setup`), wired into `install.sh` step 8 and `update.sh`.
- `pv-image-generation` project skill rendered from `tools/templates/image-generation-skill.md`.

- Merged via PR #1260 (`7edd2fc`, 2026-12-18).

## Learnings

- Osaurus: server `127.0.0.1:1337`, `POST /v1/images/generations` (model, prompt, size, seed, `response_format: b64_json`), `GET /v1/images/models` shows readiness. Image models only load from `~/MLXModels/image/`. `osaurus pull` can skip index files (L-0108).
- Qwen-Image 2.1 sizes must be multiples of 32, about 1 MP max. Turbo ~40 s, standard ~140 s at 1 MP on an M5 Pro.
- Qwen copies quoted text reliably; it garbles invented text (axes, cells) and ignores colour tones. Per-row badge wording fixed dropped pills (0/3 → 3/3 seeds). Hex colours barely change text tone.
- Gemini REST: `POST /v1beta/models/<model>:generateContent`, header `x-goog-api-key`, `generationConfig.imageConfig.aspectRatio`; image in `candidates[0].content.parts[].inlineData` (often JPEG).
- OpenAI GPT image models accept 1024x1024, 1536x1024, 1024x1536; GPT Image 1 is retired.
- Jest in `.claude/worktrees/` needs a config override (L-0109).
