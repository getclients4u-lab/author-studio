# Author Studio ✍️

A web frontend for the **multi-genre-author** OpenClaw skill — a universal long-form
authoring pipeline for fiction and nonfiction.

## Features

- **Project setup** — title, genre, fiction/nonfiction, style, tone, audience, POV, length.
- **Outline** — one-click structured outline (fiction acts/characters or nonfiction framework).
- **Draft** — chapter-by-chapter drafting with continuity (prior chapters fed back in).
- **Export** — Markdown download (EPUB/DOCX/PDF via pandoc on the companion backend).

## Architecture

- **Frontend** — static single-page app in `public/` (no build step).
- **API** — Vercel serverless function at `api/generate.js` that proxies to **DeepSeek**.
- **Brain** — DeepSeek `chat/completions` (configurable base URL + model).

## Environment variables (Vercel)

| Var | Required | Default |
|---|---|---|
| `DEEPSEEK_API_KEY` | ✅ | — |
| `DEEPSEEK_BASE_URL` | — | `https://api.deepseek.com` |
| `DEEPSEEK_MODEL` | — | `deepseek-chat` |

## Local dev

```bash
vercel dev
```

Then open the printed URL. `public/` is served statically and `api/generate.js` runs as a function.

## Roadmap

- EPUB / DOCX / PDF export via pandoc (companion backend).
- Audiobook narration queue via self-hosted Chatterbox TTS + ffmpeg.
- Server-side project persistence (Vercel KV) so projects sync across devices.
