import { NextResponse } from "next/server";
import { getLists } from "@/lib/clickup";

export async function GET() {
  try {
    const lists = await getLists();

    return NextResponse.json({ success: true, lists });
  } catch (err) {
    console.error("ClickUp get lists error:", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
