import { NextRequest, NextResponse } from "next/server";
import {
  startTimeTracking,
  stopTimeTracking,
  getCurrentTimeEntry,
} from "@/lib/clickup";
import {
  TimeTrackingStartRequest,
  TimeTrackingResponse,
} from "@/types/task";

// POST - Start time tracking for a task
export async function POST(req: NextRequest) {
  try {
    const body: TimeTrackingStartRequest = await req.json();

    if (!body.task_id) {
      return NextResponse.json<TimeTrackingResponse>(
        { success: false, error: "task_id is required" },
        { status: 400 }
      );
    }

    const entry = await startTimeTracking(body.task_id);

    return NextResponse.json<TimeTrackingResponse>({
      success: true,
      entry,
    });
  } catch (err) {
    console.error("Time tracking start error:", err);
    return NextResponse.json<TimeTrackingResponse>(
      {
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

// DELETE - Stop current time tracking
export async function DELETE() {
  try {
    const entry = await stopTimeTracking();

    return NextResponse.json<TimeTrackingResponse>({
      success: true,
      entry,
    });
  } catch (err) {
    console.error("Time tracking stop error:", err);
    return NextResponse.json<TimeTrackingResponse>(
      {
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

// GET - Get current active time entry
export async function GET() {
  try {
    const entry = await getCurrentTimeEntry();

    return NextResponse.json<TimeTrackingResponse>({
      success: true,
      entry: entry ?? undefined,
    });
  } catch (err) {
    console.error("Time tracking get error:", err);
    return NextResponse.json<TimeTrackingResponse>(
      {
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
