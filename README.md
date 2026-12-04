# Vinxa Web

Browser meeting recorder that captures microphone and/or meeting tab audio, streams live transcription with speaker labels, and generates shareable read-only meeting notes.

Works in desktop Chrome and Edge.

## Environment Variables

Copy `.env.example` to `.env.local` for local development, and configure the same variables in Vercel:

| Variable | Description | Required |
| --- | --- | --- |
| `DEEPGRAM_API_KEY` | Deepgram API key used server-side by `/api/dg-token` to mint short-lived streaming tokens | Yes |
| `ANTHROPIC_API_KEY` | Anthropic API key used server-side by `/api/notes` (`claude-sonnet-5-5`) | Yes |
| `MONGODB_URI` | MongoDB connection string used by `/api/notes` and `/n/[id]` | Yes |
| `WEBHOOK_URL` | Optional webhook URL for notifications | No |

## Development

```bash
npm install
npm run dev
```

Verify environment configuration locally or on Vercel via `GET /api/health`.

## Webhook Integration (`POST /api/webhook`)

Set `WEBHOOK_URL` in your environment to receive action items when clicking **Send to Jira / Azure DevOps** on a shared note page.

Payload shape:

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
