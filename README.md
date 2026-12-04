# Vinxa

Vinxa is a real-time meeting transcription, live summary, and shareable notes web app. It captures microphone and/or meeting tab audio, streams live diarized transcripts via Deepgram, builds a rolling "Catch me up" summary, and generates structured decisions, action items, highlights, and Q&A on a shareable link.

## Architecture

```mermaid
flowchart LR
  Browser["Browser (Chrome/Edge)\nMic + Tab Audio + PiP Widget"] -->|WSS audio| Deepgram["Deepgram Nova-3"]
  Deepgram -->|Transcript lines| Browser
  Browser -->|Every 60s| Rolling["/api/rolling\n(claude-haiku-5-5)"]
  Browser -->|On Stop| NotesAPI["/api/notes\n(claude-sonnet-5-5)"]
  NotesAPI -->|Save| Mongo["MongoDB (vinxa.notes)"]
  Share["Share Page (/n/[id])"] -->|Q&A| AskAPI["/api/ask\n(claude-sonnet-5-5)"]
  Share -->|Action items| WebhookAPI["/api/webhook"]
  WebhookAPI -->|POST JSON| External["Jira / Azure DevOps Webhook"]
```

## Browser Requirements

- **Desktop Chrome or Edge** is required for:
  - Meeting tab audio capture (`getDisplayMedia` with tab audio).
  - Floating **Document Picture-in-Picture** widget (`window.documentPictureInPicture`).
  - Unsupported browsers automatically fall back to the in-page floating widget.

## Setup & Environment Variables

Create `.env.local` in the project root:

```env
DEEPGRAM_API_KEY=your_deepgram_api_key
ANTHROPIC_API_KEY=your_anthropic_api_key
MONGODB_URI=mongodb+srv://...
WEBHOOK_URL=https://webhook.site/your-id
NEXT_PUBLIC_BASE_URL=http://localhost:3000
```

## Run Steps

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Seed a Demo Note

```bash
node scripts/seed.mjs
```

This inserts a demo note into MongoDB and prints its share URL.

## Webhook Integration (`POST /api/webhook`)

Clicking **Send to Jira / Azure DevOps** on a shared note page sends a `POST` request (5s timeout, 30s per-note cooldown) to `WEBHOOK_URL` with:

```json
{
  "title": "Meeting title",
  "shareUrl": "https://your-domain/n/<noteId>",
  "actionItems": [
    {
      "task": "Action item description",
      "owner": "Name or null",
      "due": "Day/date or null",
      "sourceTime": 123
    }
  ]
}
```

## 3-Minute Demo Script

1. Open [http://localhost:3000](http://localhost:3000) in Chrome or Edge.
2. Select **Both** (Mic + Meeting tab) and click **Start recording** — the floating Picture-in-Picture widget opens.
3. Have two people discuss a pricing decision where **Priya will send the quote by Friday**.
4. Press **Highlight** once during the discussion.
5. Press **Stop** (or **Stop and get notes**).
6. Open the generated `/n/<id>` share link in an **Incognito** window.
7. Click an **action item** timestamp chip to jump to and flash the exact transcript line.
8. In **Ask this meeting**, ask: `"what did we decide on pricing?"` and click the returned `[noteId @ m:ss]` citation.

### Pre-Seeded Backup Note

- Backup share URL: `http://localhost:3000/n/demo-backup` (run `node scripts/seed.mjs` to generate a fresh seeded URL).
