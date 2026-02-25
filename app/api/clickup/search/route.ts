import { NextRequest, NextResponse } from "next/server";
import { searchTasks } from "@/lib/clickup";
import { ClickUpSearchRequest, ClickUpSearchResponse } from "@/types/task";

export async function POST(req: NextRequest) {
  try {
    const body: ClickUpSearchRequest = await req.json();

    if (!body.keywords || !Array.isArray(body.keywords) || body.keywords.length === 0) {
      return NextResponse.json<ClickUpSearchResponse>(
        { success: false, error: "keywords must be a non-empty array" },
        { status: 400 }
      );
    }

    const tasks = await searchTasks(body.keywords);

    return NextResponse.json<ClickUpSearchResponse>({
      success: true,
      tasks,
    });
  } catch (err) {
    console.error("ClickUp search error:", err);
    return NextResponse.json<ClickUpSearchResponse>(
      {
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
