import { MongoClient } from "mongodb";
import { nanoid } from "nanoid";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is not set.");
  process.exit(1);
}

const client = new MongoClient(uri);
await client.connect();

const db = client.db("vinxa");
const collection = db.collection("notes");

const id = nanoid(10);
const demoNote = {
  id,
  title: "Q3 Pricing & Launch Sync",
  summary:
    "The team agreed to launch the Pro tier at $19/month with a 14-day free trial and scheduled the beta rollout for next Tuesday.",
  decisions: [
    { text: "Set Pro tier pricing to $19/month.", sourceTime: 42 },
    { text: "Include a 14-day free trial for all new teams.", sourceTime: 95 },
  ],
  actionItems: [
    {
      task: "Publish updated pricing page",
      owner: "Zaid",
      due: "Monday",
      sourceTime: 130,
    },
    {
      task: "Send beta invites to design partners",
      owner: "Vani",
      due: "Tuesday",
      sourceTime: 165,
    },
  ],
  highlights: [{ t: 42, label: "Pricing decision" }, { t: 130, label: "Launch owner" }],
  lines: [
    { speaker: 0, start: 12, text: "Let's finalize the Pro tier pricing today." },
    { speaker: 1, start: 42, text: "We should set Pro tier pricing to $19/month." },
    { speaker: 0, start: 95, text: "Agreed, and let's include a 14-day free trial." },
    { speaker: 1, start: 130, text: "Zaid will publish the updated pricing page by Monday." },
    { speaker: 0, start: 165, text: "Vani will send beta invites on Tuesday." },
  ],
  createdAt: Date.now(),
};

await collection.insertOne(demoNote);
await client.close();

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
console.log(`Seeded demo note: ${baseUrl}/n/${id}`);
