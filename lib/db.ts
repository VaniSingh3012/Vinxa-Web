import { MongoClient, type Collection } from "mongodb";
import type { Notes } from "./types";

const globalForMongo = globalThis as typeof globalThis & {
  __vinxaMongoClient?: Promise<MongoClient>;
};

function getClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not configured.");
  }
  if (!globalForMongo.__vinxaMongoClient) {
    const client = new MongoClient(uri);
    globalForMongo.__vinxaMongoClient = client.connect();
  }
  return globalForMongo.__vinxaMongoClient;
}

export async function getNotesCollection(): Promise<Collection<Notes>> {
  const client = await getClientPromise();
  return client.db("vinxa").collection<Notes>("notes");
}
