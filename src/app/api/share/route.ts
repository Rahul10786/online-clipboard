import { NextResponse } from "next/server";
import { db } from "@/lib/firebaseAdmin";

// Helper to generate a 6-digit numeric code
function generateCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function POST(request: Request) {
  try {
    const { text } = await request.json();

    if (!text || typeof text !== "string") {
      return NextResponse.json({ error: "Invalid text provided" }, { status: 400 });
    }

    // Generate unique code
    let code = generateCode();
    let isUnique = false;
    let attempts = 0;

    // Verify uniqueness by checking Firestore doc existence
    while (!isUnique && attempts < 10) {
      const doc = await db.collection("clips").doc(code).get();
      if (!doc.exists) {
        isUnique = true;
      } else {
        code = generateCode();
      }
      attempts++;
    }

    if (!isUnique) {
      return NextResponse.json({ error: "Could not generate unique code. Please try again." }, { status: 500 });
    }

    // Set expiration to 2 hours from now
    const expiresAt = Date.now() + 2 * 60 * 60 * 1000;

    // Store the text in Firestore
    await db.collection("clips").doc(code).set({
      text,
      expiresAt,
    });

    return NextResponse.json({ code, message: "Text saved to cloud successfully" }, { status: 200 });
  } catch (error) {
    console.error("POST /api/share error:", error);
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 });
  }
}
