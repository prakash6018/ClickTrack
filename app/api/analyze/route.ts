import { NextRequest, NextResponse } from "next/server";
import { analyzeBrowsingActivity } from "@/lib/ai";
import { enrichBrowsingEntries } from "@/lib/github";
import { AnalyzeRequest } from "@/types/task";

export async function POST(req: NextRequest) {
  try {
    const body: AnalyzeRequest = await req.json();

    if (!body.entries || !Array.isArray(body.entries) || body.entries.length === 0) {
      return NextResponse.json(
        { success: false, error: "entries must be a non-empty array" },
        { status: 400 }
      );
    }

    // Validate each entry has required fields
    for (const entry of body.entries) {
      if (!entry.domain || !entry.title || !entry.url || typeof entry.duration_minutes !== "number") {
        return NextResponse.json(
          {
            success: false,
            error: "Each entry must have domain, title, url (strings) and duration_minutes (number)",
          },
          { status: 400 }
        );
      }
    }

    // Step 1: Enrich entries with GitHub PR/issue data
    const enriched = await enrichBrowsingEntries(body.entries);
    const enrichedCount = enriched.filter((e) => e.github_pr).length;

    // Step 2: Run AI analysis with enriched data
    const result = await analyzeBrowsingActivity(enriched);

    return NextResponse.json({
      success: true,
      data: result,
      enrichment: {
        total_entries: enriched.length,
        github_enriched: enrichedCount,
        github_prs: enriched
          .filter((e) => e.github_pr)
          .map((e) => ({
            url: e.url,
            pr_title: e.github_pr!.title,
            repo: e.github_pr!.repo,
            labels: e.github_pr!.labels,
            linked_issues: e.github_pr!.linked_issues,
          })),
      },
    });
  } catch (err) {
    console.error("Analyze error:", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
