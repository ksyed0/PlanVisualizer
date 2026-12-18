---
name: pv-image-generation
description: Generates images for this project with its configured image tool ({{TOOL}}), local model first and cloud fallback second. Invoke whenever a task needs an image - hero images, illustrations, placeholders, slide or document visuals, posters, icons, UI mock-ups - even if the user does not ask for one. Covers model choice, prompt wording that makes local models render text correctly, aspect ratio and checking results.
---

# Image generation (local first)

This project's image setup, written by PlanVisualizer's installer (`node tools/setup-image-gen.js` to change it):

- **Local model:** {{LOCAL}}
- **Cloud fallback:** {{FALLBACK}}
- **Tool:** `{{TOOL}}`; images are saved under `{{OUTPUT_DIR}}/` unless you pass `output_dir`.

Use the local model by default: it is free and private. Use the cloud fallback only when local fails or it is clearly the better tool, and always tell the user when an image came from the cloud, since that is billed API usage (the tool result says `"billed": true`).

## Pick the model

| Situation                                                                                | Call                                                                       |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Any ordinary image request                                                               | `quality: "fast"` ({{FAST_MODEL}})                                         |
| User asks for higher quality, more polish, "final", "best"                               | `quality: "best"` ({{BEST_MODEL}}; slower)                                 |
| Simple dashboards, app screens, infographics where you can spell out every piece of text | `quality: "fast"` with the explicit screen template below                  |
| Dense dashboards, long tables, realistic product screens, slides full of text            | Recommend the cloud fallback first (see below)                             |
| A quick draft or a side-by-side comparison                                               | `size: "thumbnail"` (about a quarter of the pixels, 3-4x faster)           |
| Image is for commercial or client work                                                   | Mention the local model's licence (see Notes) and offer the cloud fallback |

`provider: "auto"` (the default) tries the local model and falls back to the cloud model automatically when the local call fails; the result's `fallback_reason` says why. Use `provider: "cloud"` to go straight to the fallback, or `provider: "local"` to forbid it. If local fails with "Start Osaurus with: osaurus serve", run `osaurus serve` once, wait a few seconds and retry before falling back.

### Dashboards and text-heavy screens

Qwen-Image (the default local model) copies quoted text reliably but garbles small text it has to invent (chart axes, tick labels, table cells), and it does not hold exact text colours. With the explicit screen template below it rendered a busy dashboard (sidebar, four KPI cards, labelled bar chart, 4-row table with status pills; about 45 text items) correctly in about 40 s.

Recommend the cloud fallback (a Gemini 3 Pro-class model did this best in testing) when:

- the screen is for a presentation or a client and every badge, colour and tone must be exact;
- there are more than about 50 text items or long tables;
- the text cannot be listed in full in the prompt.

When recommending it, say in one or two sentences that the cloud model gives clearer dense screens and is billed, and offer a quick comparison: generate the same prompt locally with `size: "thumbnail"` and with `provider: "cloud"`, show both, and let the user choose. If the user has already said which model to use, skip the offer.

## Write the prompt

Formula: `[style] [subject] [composition] [setting / mood] [colours]`.

For local models in particular:

- **Quote every piece of text** that must appear, exactly as it should read: `headline "SHIP PLANS, NOT SLIDES"`. Unquoted text comes out garbled.
- Keep on-image text short: titles, a few labels, a short footer.
- **State counts and positions** ("exactly four people", "on the left") and check them in the result; fast models sometimes drop part of a request.
- **Name a colour for each element** ("coral headline, white subtitle").
- Fast (distilled) models ignore negative prompts: say what you want, not what to avoid. A closing "No other text anywhere." does help.

### Explicit screen template (dashboards, UI, infographics)

Write the prompt like a spec: every element in reading order, every string quoted, every count and shape stated.

```
Flat full-screen [kind of screen] UI, [light/dark] theme, [background colour], no device frame, crisp vector UI.
Top row: [N] equal [colour] cards with rounded corners.
Card 1: small grey label "[LABEL]" above large black number "[VALUE]".
Card 2: ...
Below: one wide [colour] panel titled "[TITLE]" containing a simple vertical bar chart with exactly [N] solid [colour] bars, evenly spaced, heights [rising from short to tall / e.g. short, tall, medium].
Under each bar one label, left to right: "[L1]", "[L2]", ....
Left axis labels from bottom to top: "[0]", "[10]", "[20]", "[30]".
[Optional table] A [colour] panel titled "[TITLE]" containing a table with a grey header row and exactly [N] data rows.
Header row, left to right: "[H1]", "[H2]", "[H3]", "[H4]".
[If a column has badges] Every [Status] cell is a small rounded pill badge with white text.
Row 1: "[a]", "[b]", status "[X]" in a [green] pill badge, "[d]".
Row 2: "[a]", "[b]", status "[Y]" in a [red] pill badge, "[d]".
No other text anywhere.
```

Rules behind it:

- **Quote every string**, including chart labels and axis numbers. Use short labels ("S1" rather than "Sprint 1") where space is tight.
- **State the count** of every repeated thing (cards, bars, rows, icons) and **describe the shape of the data** (bar heights, trend). Without heights, bars come out nearly equal.
- **Name the view**: "flat full-screen UI, no device frame", or the model may draw a monitor around it.
- **Close with "No other text anywhere."** so it does not invent extra labels. If axis numbers do not matter, say "The chart has no axis numbers, no tick labels, no gridlines and no legend."
- **Spell out tables row by row**, each row on its own line with every cell quoted.
- **Describe every styled element where it appears**, not in one shared line at the end: `Row 1: "EPIC-01", "Ana", status "Active" in a green pill badge, "80%"`. With a single shared line ("\"Active\" in green pills") the first pill was dropped on 3 of 3 seeds; per-row wording got every pill right on 3 of 3. The same applies to coloured tags, icons and highlights.
- **Landing-page heroes:** describe the nav bar left to right (logo, links, button), then the headline and subheadline line by line ("line 1 \"Ship plans,\" and line 2 \"not slides.\""), then each button with its fill, outline and text colour, then the product visual. Text and buttons come out right; text **tones** do not: a "grey" subheadline came out near-black, and even a hex colour (`#6B7280`) only lightened it slightly. If a tone matters, use the cloud fallback, or set the colour in the real HTML/CSS rather than in the image.

## Aspect ratio and size

`aspect_ratio`: `16:9` hero images, headers and slides; `1:1` thumbnails, social, icons; `9:16` mobile and stories; `4:3` / `3:4` blog and posters; `3:2` / `2:3` photo-style.

`size`: `full` (about 1 megapixel, the default) for deliverables; `thumbnail` for drafts and comparisons. Use `seed` to regenerate the same local image with a small prompt change.

## Where files go and checking results

Save into the project's existing image folder (for example `assets/`, `public/images/`, `docs/images/`) with `output_dir` and a descriptive `filename`; the tool adds the right extension (cloud models may return JPEG). Look at every result before using it: check the spelling of all text, counts, badges and colours, and regenerate with a new seed or a tighter prompt if anything is wrong.

## Notes

- **Licence:** Qwen-Image 2.x is under the Qwen Research License (research and non-commercial use). For commercial or client work, say so and offer the cloud fallback.
- **Osaurus:** local server at `http://127.0.0.1:1337` (`osaurus serve`); image models live in `~/MLXModels/image/`. Download new ones in Osaurus Settings → Images, or re-run `node tools/setup-image-gen.js`.
- **Cloud keys** come only from environment variables (`GEMINI_API_KEY`, `OPENAI_API_KEY`); never write a key into a project file.
