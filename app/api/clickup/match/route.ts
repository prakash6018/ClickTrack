import { NextRequest, NextResponse } from "next/server";
import { fetchMonthTasks } from "@/lib/clickup";
import { matchAllTasks } from "@/lib/taskMatcher";
import { SuggestedTask } from "@/types/task";

export async function POST(req: NextRequest) {
  try {
    const body: { tasks: SuggestedTask[] } = await req.json();

    if (!body.tasks || !Array.isArray(body.tasks) || body.tasks.length === 0) {
      return NextResponse.json(
        { success: false, error: "tasks must be a non-empty array" },
        { status: 400 }
      );
    }

    // Fetch all ClickUp tasks from the past month (paginated)
    const clickupTasks = await fetchMonthTasks();

    // Run matching for each suggested task
    const results = matchAllTasks(body.tasks, clickupTasks);

    return NextResponse.json({
      success: true,
      total_clickup_tasks: clickupTasks.length,
      results,
    });
  } catch (err) {
    console.error("ClickUp match error:", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
