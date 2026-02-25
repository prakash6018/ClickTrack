import { GitHubPR, BrowsingEntry, EnrichedBrowsingEntry } from "@/types/task";

const GITHUB_API = "https://api.github.com";

function getHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "ClickTrack",
  };
  const token = process.env.GITHUB_TOKEN;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

// ── Parse GitHub PR/Issue URL ──

interface ParsedGitHubUrl {
  owner: string;
  repo: string;
  type: "pull" | "issues";
  number: number;
}

export function parseGitHubUrl(url: string): ParsedGitHubUrl | null {
  // Matches: github.com/{owner}/{repo}/pull/{number}
  //          github.com/{owner}/{repo}/issues/{number}
  const match = url.match(
    /github\.com\/([^/]+)\/([^/]+)\/(pull|issues)\/(\d+)/
  );
  if (!match) return null;

  return {
    owner: match[1],
    repo: match[2],
    type: match[3] as "pull" | "issues",
    number: parseInt(match[4], 10),
  };
}

// ── Fetch PR Details ──

export async function fetchPRDetails(
  owner: string,
  repo: string,
  prNumber: number
): Promise<GitHubPR | null> {
  try {
    const headers = getHeaders();

    // Fetch PR data
    const prRes = await fetch(
      `${GITHUB_API}/repos/${owner}/${repo}/pulls/${prNumber}`,
      { headers }
    );

    if (!prRes.ok) {
      console.warn(
        `GitHub PR fetch failed (${prRes.status}): ${owner}/${repo}#${prNumber}`
      );
      return null;
    }

    const pr = await prRes.json();

    // Extract linked issues from PR body
    const linkedIssues = extractLinkedIssues(pr.body || "", owner, repo);

    // Fetch PR files (changed files) for context
    let changedFiles: string[] = [];
    try {
      const filesRes = await fetch(
        `${GITHUB_API}/repos/${owner}/${repo}/pulls/${prNumber}/files?per_page=30`,
        { headers }
      );
      if (filesRes.ok) {
        const files = await filesRes.json();
        changedFiles = files.map((f: { filename: string }) => f.filename);
      }
    } catch {
      // non-critical
    }

    return {
      url: pr.html_url,
      number: pr.number,
      title: pr.title,
      body: truncate(pr.body || "", 500),
      state: pr.state,
      merged: pr.merged || false,
      repo: `${owner}/${repo}`,
      labels: (pr.labels || []).map((l: { name: string }) => l.name),
      linked_issues: linkedIssues,
      changed_files: changedFiles.slice(0, 20),
      head_branch: pr.head?.ref || "",
      created_at: pr.created_at,
      updated_at: pr.updated_at,
    };
  } catch (err) {
    console.warn("GitHub PR fetch error:", err);
    return null;
  }
}

// ── Fetch Issue Details ──

export async function fetchIssueDetails(
  owner: string,
  repo: string,
  issueNumber: number
): Promise<GitHubPR | null> {
  try {
    const headers = getHeaders();

    const res = await fetch(
      `${GITHUB_API}/repos/${owner}/${repo}/issues/${issueNumber}`,
      { headers }
    );

    if (!res.ok) return null;

    const issue = await res.json();

    return {
      url: issue.html_url,
      number: issue.number,
      title: issue.title,
      body: truncate(issue.body || "", 500),
      state: issue.state,
      merged: false,
      repo: `${owner}/${repo}`,
      labels: (issue.labels || []).map((l: { name: string }) => l.name),
      linked_issues: [],
      changed_files: [],
      head_branch: "",
      created_at: issue.created_at,
      updated_at: issue.updated_at,
    };
  } catch {
    return null;
  }
}

// ── Extract linked issue references from PR body ──

function extractLinkedIssues(
  body: string,
  defaultOwner: string,
  defaultRepo: string
): string[] {
  const issues: string[] = [];

  // "Fixes #123", "Closes #456", "Resolves #789"
  const closePatterns =
    /(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi;
  let match;
  while ((match = closePatterns.exec(body)) !== null) {
    issues.push(`${defaultOwner}/${defaultRepo}#${match[1]}`);
  }

  // "Fixes owner/repo#123"
  const crossRepoPattern =
    /(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+([a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+)#(\d+)/gi;
  while ((match = crossRepoPattern.exec(body)) !== null) {
    issues.push(`${match[1]}#${match[2]}`);
  }

  // Also catch bare #NNN references
  const barePattern = /(?<!\w)#(\d+)/g;
  while ((match = barePattern.exec(body)) !== null) {
    const ref = `${defaultOwner}/${defaultRepo}#${match[1]}`;
    if (!issues.includes(ref)) {
      issues.push(ref);
    }
  }

  return [...new Set(issues)];
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max) + "...";
}

// ── Fetch User's PRs from the Past Month ──

export async function fetchUserMonthPRs(): Promise<GitHubPR[]> {
  const headers = getHeaders();

  // Get authenticated user
  const userRes = await fetch(`${GITHUB_API}/user`, { headers });
  if (!userRes.ok) {
    throw new Error(
      `GitHub auth failed (${userRes.status}) — is GITHUB_TOKEN set?`
    );
  }
  const user = await userRes.json();
  const username: string = user.login;

  // Date 30 days ago in YYYY-MM-DD
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const sinceStr = since.toISOString().split("T")[0];

  // Search for PRs authored by user, created in the last month
  // Also include PRs where user is involved (reviewer, assignee)
  const queries = [
    `author:${username} type:pr created:>=${sinceStr}`,
    `reviewed-by:${username} type:pr created:>=${sinceStr}`,
  ];

  const allPRs = new Map<string, GitHubPR>();

  for (const q of queries) {
    let page = 1;
    const maxPages = 5; // 5 pages * 100 = 500 PRs max per query

    while (page <= maxPages) {
      const url = new URL(`${GITHUB_API}/search/issues`);
      url.searchParams.set("q", q);
      url.searchParams.set("sort", "updated");
      url.searchParams.set("order", "desc");
      url.searchParams.set("per_page", "100");
      url.searchParams.set("page", String(page));

      const res = await fetch(url.toString(), { headers });
      if (!res.ok) break;

      const data = await res.json();
      const items = data.items || [];

      for (const item of items) {
        // Skip if we already have this PR
        const key = item.html_url;
        if (allPRs.has(key)) continue;

        // Extract owner/repo from repository_url
        const repoMatch = (item.repository_url || "").match(
          /repos\/([^/]+)\/([^/]+)$/
        );
        const owner = repoMatch ? repoMatch[1] : "";
        const repo = repoMatch ? repoMatch[2] : "";
        const repoFull = `${owner}/${repo}`;

        const linkedIssues = extractLinkedIssues(
          item.body || "",
          owner,
          repo
        );

        allPRs.set(key, {
          url: item.html_url,
          number: item.number,
          title: item.title,
          body: truncate(item.body || "", 500),
          state: item.state,
          merged: item.pull_request?.merged_at != null,
          repo: repoFull,
          labels: (item.labels || []).map((l: { name: string }) => l.name),
          linked_issues: linkedIssues,
          changed_files: [], // Not available from search API
          head_branch: "", // Not available from search API
          created_at: item.created_at,
          updated_at: item.updated_at,
        });
      }

      if (items.length < 100) break;
      page++;
    }
  }

  // Sort by updated_at descending
  const prs = Array.from(allPRs.values());
  prs.sort(
    (a, b) =>
      new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  );

  return prs;
}

// ── Enrich Browsing Entries ──

/**
 * Takes browsing entries, detects GitHub PR/issue URLs,
 * fetches their details, and returns enriched entries.
 * Non-GitHub entries pass through unchanged.
 */
export async function enrichBrowsingEntries(
  entries: BrowsingEntry[]
): Promise<EnrichedBrowsingEntry[]> {
  const enriched: EnrichedBrowsingEntry[] = [];

  // Batch GitHub fetches with concurrency limit
  const githubEntries: {
    index: number;
    parsed: ParsedGitHubUrl;
  }[] = [];

  for (let i = 0; i < entries.length; i++) {
    const parsed = parseGitHubUrl(entries[i].url);
    if (parsed) {
      githubEntries.push({ index: i, parsed });
    }
  }

  // Fetch in parallel (max 5 concurrent)
  const prMap = new Map<number, GitHubPR | null>();
  const batchSize = 5;
  for (let i = 0; i < githubEntries.length; i += batchSize) {
    const batch = githubEntries.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map(({ parsed }) => {
        if (parsed.type === "pull") {
          return fetchPRDetails(parsed.owner, parsed.repo, parsed.number);
        }
        return fetchIssueDetails(parsed.owner, parsed.repo, parsed.number);
      })
    );
    for (let j = 0; j < batch.length; j++) {
      const result = results[j];
      prMap.set(
        batch[j].index,
        result.status === "fulfilled" ? result.value : null
      );
    }
  }

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const pr = prMap.get(i);
    enriched.push({
      ...entry,
      github_pr: pr ?? undefined,
    });
  }

  return enriched;
}
