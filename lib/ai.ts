import OpenAI from "openai";
import { EnrichedBrowsingEntry, AnalysisResult } from "@/types/task";

function getClient(): OpenAI {
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

const MASTER_PROMPT = `You are a productivity analyst. Your job is to analyze browsing history data and infer what work the user was doing, then generate actionable ClickUp task suggestions.

## Input Format

You receive an array of browsing entries. Each entry has:
- domain, title, url, duration_minutes

Some entries are **enriched with GitHub PR/issue data** — these have a "github_pr" field containing:
- title: The actual PR/issue title
- body: PR/issue description (may include what it fixes, implementation details)
- repo: The repository (owner/repo)
- labels: GitHub labels (e.g., "bug", "feature", "urgent")
- linked_issues: Issues referenced in the PR body (e.g., "Fixes #123")
- changed_files: Files modified in the PR
- head_branch: The feature branch name (often describes the work)
- state: open/closed
- merged: whether the PR was merged

## Rules

1. ONLY output valid JSON matching the schema below. No markdown, no commentary.
2. Be CONSERVATIVE. Only suggest tasks when there is clear evidence from the browsing data.
3. Group related browsing entries into work sessions based on domain similarity, temporal proximity, and topic coherence.
4. For each session, infer the primary work intent (e.g., "debugging authentication issue", "reviewing Stripe integration PR").
5. Generate concrete, specific task titles — not vague ones like "do research".
6. **When GitHub PR data is available, USE IT to generate much more specific tasks:**
   - Use the actual PR title as the basis for the task title
   - Include the repo name and PR/issue number in the task title
   - Use PR labels to help classify the task
   - Use linked_issues to generate search_keywords (e.g., "auth", "ACME-123")
   - Use changed_files to understand the scope (e.g., "auth/middleware.ts" → authentication work)
   - Use the branch name as a hint (e.g., "fix/token-refresh" → token refresh fix)
   - If a PR fixes an issue, the task should reference that issue
7. Classify each task:
   - "existing_candidate": if the browsing pattern suggests the user was working on an already-known task (e.g., reviewing a PR for an existing issue, debugging, updating docs). **PRs that reference issues are almost always existing_candidate.**
   - "new_task": if the browsing suggests a new piece of work that should be tracked.
8. Confidence levels:
   - "high": clear evidence from multiple entries OR a GitHub PR with detailed metadata.
   - "medium": reasonable inference from 2+ entries.
   - "low": single entry or ambiguous intent. Only include low-confidence tasks if they represent significant time spent (>10 min).
9. The evidence array must contain specific URLs or titles from the input that support the task suggestion.
10. search_keywords should include:
    - Terms from the PR title and labels
    - Repository name and issue numbers
    - Technical terms from changed files or branch names
    - Terms useful for finding matching tasks in ClickUp
11. Do NOT hallucinate URLs, titles, or facts not present in the input.
12. When a PR is linked to issues, include those issue references in the task description.

## Output Schema

{
  "summary": "One-paragraph overview of the user's work session",
  "sessions": [
    {
      "id": "session_1",
      "label": "Short label for the session",
      "intent": "What the user was trying to accomplish",
      "entries": [ /* subset of input entries belonging to this session (without github_pr to save space) */ ],
      "total_minutes": 0
    }
  ],
  "tasks": [
    {
      "id": "task_1",
      "title": "Concrete task title (include PR#/issue# when available)",
      "description": "What needs to be done, based on observed activity. Include PR links and issue refs.",
      "classification": "existing_candidate" | "new_task",
      "confidence": "high" | "medium" | "low",
      "evidence": ["URL or title from input that supports this"],
      "search_keywords": ["keyword1", "keyword2", "repo-name", "issue-123"],
      "estimated_effort_minutes": 30,
      "session_id": "session_1"
    }
  ],
  "recommendations": [
    "Optional actionable suggestions about work patterns or time management"
  ]
}`;

function summarizeEntries(entries: EnrichedBrowsingEntry[]): string {
  return JSON.stringify(
    entries.map((e) => {
      const base: Record<string, unknown> = {
        domain: e.domain,
        title: e.title,
        url: e.url,
        duration_minutes: e.duration_minutes,
      };

      // Include GitHub PR data when available
      if (e.github_pr) {
        base.github_pr = {
          title: e.github_pr.title,
          body: e.github_pr.body,
          repo: e.github_pr.repo,
          labels: e.github_pr.labels,
          linked_issues: e.github_pr.linked_issues,
          changed_files: e.github_pr.changed_files.slice(0, 10),
          head_branch: e.github_pr.head_branch,
          state: e.github_pr.state,
          merged: e.github_pr.merged,
        };
      }

      return base;
    })
  );
}

export async function analyzeBrowsingActivity(
  entries: EnrichedBrowsingEntry[]
): Promise<AnalysisResult> {
  const summarized = summarizeEntries(entries);

  const response = await getClient().chat.completions.create({
    model: "gpt-4o",
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: MASTER_PROMPT },
      {
        role: "user",
        content: `Analyze this browsing activity and produce task suggestions:\n\n${summarized}`,
      },
    ],
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("No response from OpenAI");
  }

  const parsed = JSON.parse(content) as AnalysisResult;

  // Validate required fields exist
  if (!parsed.summary || !parsed.sessions || !parsed.tasks) {
    throw new Error("AI response missing required fields");
  }

  return parsed;
}
