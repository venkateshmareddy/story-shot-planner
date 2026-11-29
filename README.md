# AI Creative Studio (Story & Shot Planner)

An AI creative director that guides filmmakers from a rough idea or a finished story to an approved, exportable shot-by-shot plan for a short film.

Paste an idea, import a story (TXT or PDF), or record a voice note. The studio asks one adaptive question at a time, builds a scene and shot plan, and lets you edit every shot. Nothing from the AI changes your plan until you press **Apply**. When you approve a revision, you can export it as a PDF or Word blueprint.

## Features

- Start from a pasted idea, an imported story, a voice note, or genre-led idea discovery.
- Adaptive one-question interview, then a scene-by-scene shot plan (one outline call, then one call per scene in parallel).
- Chat plus an editable Story Editor with a shot timeline, a shot inspector and a "Why this shot?" panel that checks quotes against your story.
- Dialogue check against the imported story, with a **Use story wording** fix.
- Draft and Approved revisions. Later edits start a new draft. PDF and DOCX export are labelled by revision.
- Specialist reviews (cinematography, sound, editing, continuity), a story originality check and an engagement (audience retention) check.
- Token usage per model call, token estimates before each paid action, and a usage CSV download.
- Sessions are saved in the browser (`localStorage`). There is no database or login.

## Setup

Requirements: Node.js 24 and npm. `.node-version` is included for version managers.

```sh
git clone https://github.com/venkateshmareddy/story-shot-planner.git
cd story-shot-planner
npm ci
cp .env.example .env
```

Edit `.env` and add your keys (see below), then start the app:

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000).

## Keys needed (names only)

| Variable | Required | Used for |
| --- | --- | --- |
| `OPENAI_API_KEY` | Yes | Story drafting, interview, shot planning, specialist reviews |
| `GEMINI_API_KEY` | Only for voice notes | Voice note transcription |
| `GEMINI_TRANSCRIBE_MODEL` | No | Overrides the default voice model |
| `ALLOWED_STORY_MODELS`, `ALLOWED_VOICE_MODELS` | No | Comma-separated model allowlists for the Settings screen |

Keys stay on the server. They are never sent to the browser or logged. `.env` is ignored by Git. Without `OPENAI_API_KEY`, the app opens and intake works, but AI steps show "Not set up".

Story model: `gpt-6.2-sol`. Voice model: Gemini for now, switching to `gpt-transcribe` at submission time.

## Run it on the sample input

The repo includes a short synthetic screenplay, [`samples/the-last-ferry.txt`](samples/the-last-ferry.txt).

1. Start the app with `npm run dev` and open [localhost:3000](http://localhost:3000).
2. Choose **Import a story** and select `samples/the-last-ferry.txt`.
3. On **Check your story**, review the text and choose **Use this story**. A title is suggested for you.
4. Answer the interview questions in the chat. Pick a suggested option or type your own. One answer is enough to continue.
5. Choose **Create shot plan**. The plan appears in the Story Editor, with a token estimate shown first.
6. Select a shot on the timeline to see **Why this shot?** and edit it. Open **Review tools** in the chat for specialist advice and press **Apply** to accept a proposal.
7. Choose **Review & approve**, resolve or accept any listed issues, tick the confirmation and select **Approve plan**.
8. Use the export menu to download the approved PDF or Word blueprint. Open **Usage** to see tokens per call and download the usage CSV.

To start from text instead, choose **Paste an idea** and paste a sentence such as "An old ferry captain takes a boy on the last crossing before the bridge opens."

## Limits

TXT uploads up to 5 MB, PDFs up to 4 MB and 30 pages (selectable text only), and story text up to 60,000 characters. Limits are enforced on the server.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

CI (`.github/workflows/checks.yml`) runs lint, type checking and a production build on pull requests and pushes to `main`. Tests use mocked model output and need no API key.

## Project layout

- `src/app` – App Router pages, the Studio UI and API route handlers (`src/app/api/story/*`).
- `src/lib` – shared schemas, limits, session storage, approval, export and usage logic.
- `src/lib/server` – server-only OpenAI and Gemini helpers.
- `src/agents/creative-director` – prompt stages for the creative director.
- `samples` – synthetic sample story.
- `test` – `node:test` suites.
