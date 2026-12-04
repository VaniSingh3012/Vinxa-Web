import { NextResponse } from "next/server";
import { getNotesCollection } from "@/lib/db";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || id.length > 32) {
    return NextResponse.json({ error: "Invalid notes ID." }, { status: 400 });
  }

  try {
    const collection = await getNotesCollection();
    const doc = await collection.findOne(
      { id },
      { projection: { _id: 0 } }
    );

    if (!doc) {
      return NextResponse.json({ error: "Notes not found." }, { status: 404 });
    }

    return NextResponse.json(doc, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Failed to load notes." },
      { status: 500 }
    );
  }
}
