import { NextResponse } from "next/server";
import { fetchUserMonthPRs } from "@/lib/github";

export async function GET() {
  try {
    if (!process.env.GITHUB_TOKEN) {
      return NextResponse.json(
        {
          success: false,
          error: "GITHUB_TOKEN not set — add it to .env.local to fetch your PRs",
        },
        { status: 400 }
      );
    }

    const prs = await fetchUserMonthPRs();

    return NextResponse.json({
      success: true,
      count: prs.length,
      prs,
    });
  } catch (err) {
    console.error("GitHub PRs fetch error:", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
