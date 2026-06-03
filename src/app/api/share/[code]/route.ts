import { NextResponse } from "next/server";
import { db } from "@/lib/firebaseAdmin";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const code = (await params).code;

    if (!code || code.length !== 6) {
      return NextResponse.json({ error: "Invalid code format" }, { status: 400 });
    }

    const doc = await db.collection("clips").doc(code).get();

    if (!doc.exists) {
      return NextResponse.json({ error: "Code not found or has expired" }, { status: 404 });
    }

    const entry = doc.data();

    if (!entry) {
      return NextResponse.json({ error: "Failed to retrieve content" }, { status: 500 });
    }

    if (entry.expiresAt < Date.now()) {
      // Clean up manually if expired
      await db.collection("clips").doc(code).delete();
      return NextResponse.json({ error: "Code has expired" }, { status: 404 });
    }

    return NextResponse.json({ text: entry.text }, { status: 200 });
  } catch (error) {
    console.error("GET /api/share/[code] error:", error);
    return NextResponse.json({ error: "Failed to retrieve text" }, { status: 500 });
  }
}
