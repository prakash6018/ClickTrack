import { NextRequest, NextResponse } from "next/server";
import { createTask } from "@/lib/clickup";
import { ClickUpCreateRequest, ClickUpCreateResponse } from "@/types/task";

export async function POST(req: NextRequest) {
  try {
    const body: ClickUpCreateRequest = await req.json();

    if (!body.name || !body.list_id) {
      return NextResponse.json<ClickUpCreateResponse>(
        { success: false, error: "name and list_id are required" },
        { status: 400 }
      );
    }

    const task = await createTask({
      name: body.name,
      description: body.description || "",
      list_id: body.list_id,
      tags: body.tags,
      time_estimate: body.time_estimate_minutes
        ? body.time_estimate_minutes * 60 * 1000 // convert minutes to ms
        : undefined,
    });

    return NextResponse.json<ClickUpCreateResponse>({
      success: true,
      task,
    });
  } catch (err) {
    console.error("ClickUp create error:", err);
    return NextResponse.json<ClickUpCreateResponse>(
      {
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
