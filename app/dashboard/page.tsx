"use client";

import { useState, useEffect, useCallback } from "react";
import {
  BrowsingEntry,
  AnalysisResult,
  SuggestedTask,
  ClickUpTask,
  DashboardStep,
  ScoredMatch,
  MatchResult,
  GitHubPR,
} from "@/types/task";

const EXAMPLE_DATA: BrowsingEntry[] = [
  {
    domain: "github.com",
    title: "Fix auth token refresh logic - Pull Request #142",
    url: "https://github.com/acme/api/pull/142",
    duration_minutes: 25,
  },
  {
    domain: "stackoverflow.com",
    title: "How to handle JWT refresh tokens in Next.js middleware",
    url: "https://stackoverflow.com/questions/12345/jwt-refresh-nextjs",
    duration_minutes: 12,
  },
  {
    domain: "github.com",
    title: "acme/api: auth/middleware.ts",
    url: "https://github.com/acme/api/blob/main/auth/middleware.ts",
    duration_minutes: 18,
  },
  {
    domain: "docs.stripe.com",
    title: "Stripe Checkout Session - Create",
    url: "https://docs.stripe.com/api/checkout/sessions/create",
    duration_minutes: 15,
  },
  {
    domain: "docs.stripe.com",
    title: "Stripe Webhooks - Handle events",
    url: "https://docs.stripe.com/webhooks",
    duration_minutes: 10,
  },
  {
    domain: "github.com",
    title: "Add Stripe checkout integration - Issue #89",
    url: "https://github.com/acme/web/issues/89",
    duration_minutes: 8,
  },
  {
    domain: "npmjs.com",
    title: "recharts - npm",
    url: "https://www.npmjs.com/package/recharts",
    duration_minutes: 5,
  },
  {
    domain: "recharts.org",
    title: "Recharts - Getting Started",
    url: "https://recharts.org/en-US/guide",
    duration_minutes: 14,
  },
];

// ── Score color helper ──

function scoreColor(score: number): string {
  if (score >= 50) return "text-green-700 bg-green-50 border-green-300";
  if (score >= 25) return "text-yellow-700 bg-yellow-50 border-yellow-300";
  return "text-zinc-500 bg-zinc-50 border-zinc-200";
}

// ── Confidence Badge ──

function ConfidenceBadge({ level }: { level: string }) {
  const colors: Record<string, string> = {
    high: "bg-green-100 text-green-800 border-green-300",
    medium: "bg-yellow-100 text-yellow-800 border-yellow-300",
    low: "bg-red-100 text-red-800 border-red-300",
  };
  return (
    <span
      className={`text-xs font-medium px-2 py-0.5 rounded border ${colors[level] || colors.low}`}
    >
      {level}
    </span>
  );
}

// ── Classification Badge ──

function ClassificationBadge({ type }: { type: string }) {
  const isExisting = type === "existing_candidate";
  return (
    <span
      className={`text-xs font-medium px-2 py-0.5 rounded border ${
        isExisting
          ? "bg-blue-100 text-blue-800 border-blue-300"
          : "bg-purple-100 text-purple-800 border-purple-300"
      }`}
    >
      {isExisting ? "Existing Task" : "New Task"}
    </span>
  );
}

// ── Match Score Pill ──

function MatchScorePill({ score }: { score: number }) {
  return (
    <span
      className={`text-xs font-bold px-2 py-0.5 rounded-full border ${scoreColor(score)}`}
    >
      {score}%
    </span>
  );
}

// ── Matched ClickUp Task Row ──

function MatchedTaskRow({
  match,
  onLink,
  onTrack,
}: {
  match: ScoredMatch;
  onLink: (task: ClickUpTask) => void;
  onTrack: (taskId: string) => void;
}) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const { clickup_task: cuTask, score, breakdown } = match;

  return (
    <div className="border border-zinc-100 rounded p-2.5 bg-zinc-50/50 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MatchScorePill score={score} />
          <div className="min-w-0">
            <p className="text-sm font-medium text-zinc-700 truncate">
              {cuTask.name}
            </p>
            <p className="text-xs text-zinc-400 truncate">
              {cuTask.status?.status} &bull; {cuTask.list?.name}
            </p>
          </div>
        </div>
        <div className="flex gap-1.5 shrink-0">
          <button
            onClick={() => setShowBreakdown(!showBreakdown)}
            className="px-2 py-1 rounded text-xs bg-zinc-100 hover:bg-zinc-200 text-zinc-500 transition"
            title="Show score breakdown"
          >
            ?
          </button>
          <button
            onClick={() => onLink(cuTask)}
            className="px-2 py-1 rounded text-xs bg-green-100 hover:bg-green-200 text-green-700 transition"
          >
            Link
          </button>
          <button
            onClick={() => onTrack(cuTask.id)}
            className="px-2 py-1 rounded text-xs bg-orange-100 hover:bg-orange-200 text-orange-700 transition"
          >
            Track
          </button>
        </div>
      </div>

      {/* Score Breakdown */}
      {showBreakdown && (
        <div className="text-xs text-zinc-400 grid grid-cols-2 gap-x-4 gap-y-0.5 pt-1 border-t border-zinc-100 mt-1">
          <span>Keywords: {breakdown.keyword_score}/30</span>
          <span>Title overlap: {breakdown.title_similarity}/30</span>
          <span>Fuzzy match: {breakdown.bigram_similarity}/20</span>
          <span>URL/ticket: {breakdown.evidence_url_match}/20</span>
          {breakdown.matched_keywords.length > 0 && (
            <span className="col-span-2">
              Matched: {breakdown.matched_keywords.join(", ")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// ── Task Card ──

function TaskCard({
  task,
  autoMatches,
  onCreate,
  onTrack,
  lists,
}: {
  task: SuggestedTask;
  autoMatches: ScoredMatch[];
  onCreate: (task: SuggestedTask, listId: string) => void;
  onTrack: (taskId: string) => void;
  lists: { id: string; name: string }[];
}) {
  const [editTitle, setEditTitle] = useState(task.title);
  const [editDesc, setEditDesc] = useState(task.description);
  const [selectedList, setSelectedList] = useState(lists[0]?.id || "");
  const [created, setCreated] = useState(false);
  const [creating, setCreating] = useState(false);
  const [linkedTask, setLinkedTask] = useState<ClickUpTask | null>(null);
  const [showAllMatches, setShowAllMatches] = useState(false);

  const topMatch = autoMatches[0];
  const hasStrongMatch = topMatch && topMatch.score >= 25;
  const visibleMatches = showAllMatches ? autoMatches : autoMatches.slice(0, 2);

  const handleCreate = async () => {
    if (!selectedList) return;
    setCreating(true);
    try {
      const res = await fetch("/api/clickup/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editTitle,
          description: editDesc,
          list_id: selectedList,
          time_estimate_minutes: task.estimated_effort_minutes,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setCreated(true);
        setLinkedTask(data.task);
      }
    } catch {
      // silently fail for MVP
    }
    setCreating(false);
    onCreate(task, selectedList);
  };

  const handleLink = (cuTask: ClickUpTask) => {
    setLinkedTask(cuTask);
  };

  return (
    <div className="border border-zinc-200 rounded-lg p-4 space-y-3 bg-white">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1">
          <input
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            className="w-full text-sm font-semibold bg-transparent border-b border-transparent hover:border-zinc-300 focus:border-zinc-500 focus:outline-none pb-0.5"
          />
        </div>
        <div className="flex gap-1.5 shrink-0">
          <ConfidenceBadge level={task.confidence} />
          <ClassificationBadge type={task.classification} />
        </div>
      </div>

      {/* Description */}
      <textarea
        value={editDesc}
        onChange={(e) => setEditDesc(e.target.value)}
        rows={2}
        className="w-full text-sm text-zinc-600 bg-transparent border border-transparent rounded hover:border-zinc-200 focus:border-zinc-400 focus:outline-none resize-none p-1"
      />

      {/* Evidence */}
      <div>
        <p className="text-xs font-medium text-zinc-500 mb-1">Evidence:</p>
        <ul className="text-xs text-zinc-500 space-y-0.5">
          {task.evidence.map((e, i) => (
            <li key={i} className="truncate">
              &bull; {e}
            </li>
          ))}
        </ul>
      </div>

      {/* Meta */}
      <div className="flex items-center gap-3 text-xs text-zinc-400">
        <span>~{task.estimated_effort_minutes} min effort</span>
        <span>Keywords: {task.search_keywords.join(", ")}</span>
      </div>

      {/* Linked Task */}
      {linkedTask && (
        <div className="text-sm bg-green-50 border border-green-200 rounded p-2 flex items-center justify-between">
          <span>
            Linked to:{" "}
            <a
              href={linkedTask.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-green-700 underline font-medium"
            >
              {linkedTask.name}
            </a>
          </span>
          <button
            onClick={() => onTrack(linkedTask.id)}
            className="text-xs px-2 py-1 rounded bg-orange-100 hover:bg-orange-200 text-orange-700 transition ml-2"
          >
            Track Time
          </button>
        </div>
      )}

      {/* Auto-matched ClickUp tasks */}
      {!linkedTask && !created && autoMatches.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-500">
              {hasStrongMatch ? "Matched ClickUp Tasks" : "Possible Matches"}{" "}
              <span className="text-zinc-400">({autoMatches.length})</span>
            </p>
            {autoMatches.length > 2 && (
              <button
                onClick={() => setShowAllMatches(!showAllMatches)}
                className="text-xs text-blue-600 hover:text-blue-700"
              >
                {showAllMatches ? "Show less" : `Show all ${autoMatches.length}`}
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {visibleMatches.map((m) => (
              <MatchedTaskRow
                key={m.clickup_task.id}
                match={m}
                onLink={handleLink}
                onTrack={onTrack}
              />
            ))}
          </div>
        </div>
      )}

      {/* No matches — show create */}
      {!linkedTask && !created && autoMatches.length === 0 && (
        <div className="text-xs text-zinc-400 italic">
          No matching ClickUp tasks found in the past month.
        </div>
      )}

      {/* Create action — always available when not linked */}
      {!linkedTask && !created && (
        <div className="flex items-center gap-1 pt-1 border-t border-zinc-100">
          <select
            value={selectedList}
            onChange={(e) => setSelectedList(e.target.value)}
            className="text-xs border border-zinc-200 rounded px-2 py-1.5 bg-white"
          >
            {lists.length === 0 && (
              <option value="">No lists loaded</option>
            )}
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <button
            onClick={handleCreate}
            disabled={creating || !selectedList}
            className="text-xs px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white transition disabled:opacity-50"
          >
            {creating ? "Creating..." : "Create New Task"}
          </button>
        </div>
      )}

      {/* Created confirmation */}
      {created && !linkedTask && (
        <div className="text-sm text-green-700 bg-green-50 border border-green-200 rounded p-2">
          Task created in ClickUp
        </div>
      )}
    </div>
  );
}

// ── Time Tracking Indicator ──

function TimeTrackingIndicator() {
  const [active, setActive] = useState<{
    task?: { id: string; name: string };
    start: string;
  } | null>(null);
  const [elapsed, setElapsed] = useState("");

  const fetchCurrent = useCallback(async () => {
    try {
      const res = await fetch("/api/clickup/time-tracking");
      const data = await res.json();
      if (data.success && data.entry) {
        setActive(data.entry);
      } else {
        setActive(null);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchCurrent();
    const interval = setInterval(fetchCurrent, 30000);
    return () => clearInterval(interval);
  }, [fetchCurrent]);

  useEffect(() => {
    if (!active?.start) {
      setElapsed("");
      return;
    }
    const update = () => {
      const start = parseInt(active.start, 10);
      const diff = Date.now() - start;
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setElapsed(`${mins}m ${secs}s`);
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [active]);

  const handleStop = async () => {
    try {
      await fetch("/api/clickup/time-tracking", { method: "DELETE" });
      setActive(null);
    } catch {
      // ignore
    }
  };

  if (!active) return null;

  return (
    <div className="fixed bottom-4 right-4 bg-orange-500 text-white rounded-lg px-4 py-3 shadow-lg flex items-center gap-3 z-50">
      <div className="w-2 h-2 rounded-full bg-white animate-pulse" />
      <div className="text-sm">
        <span className="font-medium">{active.task?.name || "Task"}</span>
        <span className="ml-2 font-mono">{elapsed}</span>
      </div>
      <button
        onClick={handleStop}
        className="ml-2 text-xs bg-white/20 hover:bg-white/30 rounded px-2 py-1 transition"
      >
        Stop
      </button>
    </div>
  );
}

// ── PR State Badge ──

function PRStateBadge({ pr }: { pr: GitHubPR }) {
  if (pr.merged) {
    return (
      <span className="text-xs font-medium px-2 py-0.5 rounded border bg-purple-100 text-purple-800 border-purple-300">
        merged
      </span>
    );
  }
  if (pr.state === "closed") {
    return (
      <span className="text-xs font-medium px-2 py-0.5 rounded border bg-red-100 text-red-800 border-red-300">
        closed
      </span>
    );
  }
  return (
    <span className="text-xs font-medium px-2 py-0.5 rounded border bg-green-100 text-green-800 border-green-300">
      open
    </span>
  );
}

// ── Recent PRs Section ──

function RecentPRsSection({
  lists,
}: {
  lists: { id: string; name: string }[];
}) {
  const [prs, setPrs] = useState<GitHubPR[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "open" | "merged" | "closed">("all");
  const [createdMap, setCreatedMap] = useState<Record<string, ClickUpTask>>({});
  const [creatingId, setCreatingId] = useState<string | null>(null);

  const loadPRs = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/github/prs");
      const data = await res.json();
      if (data.success) {
        setPrs(data.prs || []);
        setLoaded(true);
      } else {
        setError(data.error || "Failed to fetch PRs");
      }
    } catch {
      setError("Failed to connect to GitHub API");
    }
    setLoading(false);
  };

  const handleCreateTask = async (pr: GitHubPR, listId: string) => {
    const key = pr.url;
    setCreatingId(key);
    try {
      const description = [
        `PR: ${pr.url}`,
        pr.body ? `\n${pr.body}` : "",
        pr.linked_issues.length > 0
          ? `\nLinked issues: ${pr.linked_issues.join(", ")}`
          : "",
        pr.labels.length > 0 ? `\nLabels: ${pr.labels.join(", ")}` : "",
      ].join("");

      const res = await fetch("/api/clickup/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${pr.title} (${pr.repo}#${pr.number})`,
          description,
          list_id: listId,
        }),
      });
      const data = await res.json();
      if (data.success && data.task) {
        setCreatedMap((prev) => ({ ...prev, [key]: data.task }));
      }
    } catch {
      // silent fail for MVP
    }
    setCreatingId(null);
  };

  const filteredPRs = prs.filter((pr) => {
    if (filter === "all") return true;
    if (filter === "merged") return pr.merged;
    if (filter === "closed") return pr.state === "closed" && !pr.merged;
    return pr.state === "open";
  });

  const counts = {
    all: prs.length,
    open: prs.filter((p) => p.state === "open").length,
    merged: prs.filter((p) => p.merged).length,
    closed: prs.filter((p) => p.state === "closed" && !p.merged).length,
  };

  return (
    <section className="mt-8 border-t border-zinc-200 pt-8">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">
            Recent GitHub PRs
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Your PRs from the past 30 days — create ClickUp tasks directly
          </p>
        </div>
        {!loaded && (
          <button
            onClick={loadPRs}
            disabled={loading}
            className="text-xs px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 text-white transition disabled:opacity-50"
          >
            {loading ? "Loading..." : "Load My PRs"}
          </button>
        )}
      </div>

      {error && (
        <p className="text-xs text-red-600 mb-3">{error}</p>
      )}

      {loading && (
        <div className="flex items-center gap-2 py-8 justify-center">
          <div className="w-5 h-5 border-2 border-zinc-200 border-t-zinc-600 rounded-full animate-spin" />
          <span className="text-xs text-zinc-500">
            Fetching PRs from GitHub...
          </span>
        </div>
      )}

      {loaded && !loading && (
        <>
          {/* Filter tabs */}
          <div className="flex gap-1 mb-4">
            {(["all", "open", "merged", "closed"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`text-xs px-2.5 py-1 rounded transition ${
                  filter === f
                    ? "bg-zinc-900 text-white"
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                }`}
              >
                {f} ({counts[f]})
              </button>
            ))}
          </div>

          {filteredPRs.length === 0 && (
            <p className="text-xs text-zinc-400 py-4 text-center">
              No PRs matching this filter.
            </p>
          )}

          <div className="space-y-2">
            {filteredPRs.map((pr) => {
              const key = pr.url;
              const created = createdMap[key];
              const isCreating = creatingId === key;

              return (
                <div
                  key={key}
                  className="bg-white border border-zinc-200 rounded-lg p-3 space-y-2"
                >
                  {/* PR Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-xs font-mono text-zinc-400 shrink-0">
                          {pr.repo}#{pr.number}
                        </span>
                        <PRStateBadge pr={pr} />
                        {pr.labels.map((label) => (
                          <span
                            key={label}
                            className="text-xs bg-zinc-100 text-zinc-500 rounded px-1.5 py-0.5"
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                      <a
                        href={pr.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-medium text-zinc-800 hover:text-blue-600 transition"
                      >
                        {pr.title}
                      </a>
                      {pr.body && (
                        <p className="text-xs text-zinc-400 mt-0.5 line-clamp-2">
                          {pr.body}
                        </p>
                      )}
                      {pr.linked_issues.length > 0 && (
                        <p className="text-xs text-zinc-500 mt-1">
                          Linked: {pr.linked_issues.join(", ")}
                        </p>
                      )}
                    </div>
                    <span className="text-xs text-zinc-300 shrink-0">
                      {new Date(pr.updated_at).toLocaleDateString()}
                    </span>
                  </div>

                  {/* Created confirmation */}
                  {created && (
                    <div className="text-xs bg-green-50 border border-green-200 rounded p-2 flex items-center justify-between">
                      <span className="text-green-700">
                        Created:{" "}
                        <a
                          href={created.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline font-medium"
                        >
                          {created.name}
                        </a>
                      </span>
                    </div>
                  )}

                  {/* Create Task action */}
                  {!created && (
                    <div className="flex items-center gap-1">
                      {lists.length > 0 ? (
                        <PRCreateButton
                          pr={pr}
                          lists={lists}
                          isCreating={isCreating}
                          onCreate={handleCreateTask}
                        />
                      ) : (
                        <span className="text-xs text-zinc-400">
                          Connect ClickUp to create tasks
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

// ── PR Create Button (with list selector) ──

function PRCreateButton({
  pr,
  lists,
  isCreating,
  onCreate,
}: {
  pr: GitHubPR;
  lists: { id: string; name: string }[];
  isCreating: boolean;
  onCreate: (pr: GitHubPR, listId: string) => void;
}) {
  const [listId, setListId] = useState(lists[0]?.id || "");

  return (
    <>
      <select
        value={listId}
        onChange={(e) => setListId(e.target.value)}
        className="text-xs border border-zinc-200 rounded px-2 py-1 bg-white"
      >
        {lists.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
      <button
        onClick={() => onCreate(pr, listId)}
        disabled={isCreating || !listId}
        className="text-xs px-3 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white transition disabled:opacity-50"
      >
        {isCreating ? "Creating..." : "Create Task"}
      </button>
    </>
  );
}

// ── Main Dashboard ──

export default function DashboardPage() {
  const [step, setStep] = useState<DashboardStep>("input");
  const [jsonInput, setJsonInput] = useState(
    JSON.stringify(EXAMPLE_DATA, null, 2)
  );
  const [parseError, setParseError] = useState("");
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(
    null
  );
  const [matchMap, setMatchMap] = useState<Record<string, ScoredMatch[]>>({});
  const [totalClickUpTasks, setTotalClickUpTasks] = useState<number>(0);
  const [enrichmentInfo, setEnrichmentInfo] = useState<{
    github_enriched: number;
    github_prs: { url: string; pr_title: string; repo: string; labels: string[]; linked_issues: string[] }[];
  } | null>(null);
  const [apiError, setApiError] = useState("");
  const [lists, setLists] = useState<{ id: string; name: string }[]>([]);

  // ClickUp connection status
  const [clickupStatus, setClickupStatus] = useState<
    "checking" | "connected" | "error"
  >("checking");
  const [clickupError, setClickupError] = useState("");
  const [discoveredTeams, setDiscoveredTeams] = useState<
    { id: string; name: string }[]
  >([]);

  // Check ClickUp connection + fetch lists on mount
  useEffect(() => {
    // First verify the token works by fetching teams
    fetch("/api/clickup/teams")
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.teams?.length > 0) {
          setDiscoveredTeams(data.teams);
          // Now try to fetch lists (which requires a valid team ID)
          return fetch("/api/clickup/lists")
            .then((r) => r.json())
            .then((listsData) => {
              if (listsData.success && listsData.lists) {
                setLists(listsData.lists);
                setClickupStatus("connected");
              } else {
                setClickupStatus("error");
                setClickupError(
                  listsData.error || "Could not fetch lists — check your CLICKUP_TEAM_ID"
                );
              }
            });
        } else {
          setClickupStatus("error");
          setClickupError(
            data.error || "Could not connect to ClickUp — check your API token"
          );
        }
      })
      .catch(() => {
        setClickupStatus("error");
        setClickupError("Could not reach ClickUp API");
      });
  }, []);

  const handleAnalyze = async () => {
    setParseError("");
    setApiError("");
    setMatchMap({});
    setEnrichmentInfo(null);

    let entries: BrowsingEntry[];
    try {
      entries = JSON.parse(jsonInput);
      if (!Array.isArray(entries)) throw new Error("Must be an array");
    } catch {
      setParseError("Invalid JSON. Must be an array of browsing entries.");
      return;
    }

    setStep("analyzing");

    try {
      // Step 1: AI analysis
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries }),
      });
      const data = await res.json();
      if (!data.success || !data.data) {
        setApiError(data.error || "Analysis failed");
        setStep("input");
        return;
      }

      const result: AnalysisResult = data.data;
      setAnalysisResult(result);

      // Capture GitHub enrichment info
      if (data.enrichment) {
        setEnrichmentInfo(data.enrichment);
      }

      // Step 2: Auto-match against ClickUp (month's tasks)
      setStep("matching");

      try {
        const matchRes = await fetch("/api/clickup/match", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tasks: result.tasks }),
        });
        const matchData = await matchRes.json();

        if (matchData.success && matchData.results) {
          const map: Record<string, ScoredMatch[]> = {};
          for (const mr of matchData.results as MatchResult[]) {
            map[mr.suggested_task.id] = mr.matches;
          }
          setMatchMap(map);
          setTotalClickUpTasks(matchData.total_clickup_tasks || 0);
        }
      } catch {
        // Matching failed (ClickUp not configured) — continue without matches
      }

      setStep("results");
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Network error");
      setStep("input");
    }
  };

  const handleStartTracking = async (taskId: string) => {
    try {
      await fetch("/api/clickup/time-tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task_id: taskId }),
      });
    } catch {
      // ignore for MVP
    }
  };

  const handleReset = () => {
    setStep("input");
    setAnalysisResult(null);
    setMatchMap({});
    setTotalClickUpTasks(0);
    setEnrichmentInfo(null);
    setApiError("");
    setParseError("");
  };

  return (
    <div className="min-h-screen bg-zinc-50">
      <TimeTrackingIndicator />

      {/* Header */}
      <header className="bg-white border-b border-zinc-200 px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-zinc-900">ClickTrack</h1>
            <p className="text-sm text-zinc-500">
              Browsing history to ClickUp tasks
            </p>
          </div>
          {step === "results" && (
            <button
              onClick={handleReset}
              className="text-sm px-3 py-1.5 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-700 transition"
            >
              New Analysis
            </button>
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        {/* ── ClickUp Connection Status ── */}
        {clickupStatus === "error" && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 space-y-2">
            <p className="text-sm font-medium text-red-800">
              ClickUp Connection Failed
            </p>
            <p className="text-xs text-red-600">{clickupError}</p>
            {discoveredTeams.length > 0 && (
              <div className="pt-2 border-t border-red-200">
                <p className="text-xs font-medium text-red-700 mb-1">
                  Your API token is valid. Your workspace(s):
                </p>
                {discoveredTeams.map((t) => (
                  <div
                    key={t.id}
                    className="text-xs bg-white border border-red-100 rounded px-3 py-1.5 mt-1 flex items-center justify-between"
                  >
                    <span>
                      <span className="font-medium">{t.name}</span>{" "}
                      <span className="text-red-400">ID: {t.id}</span>
                    </span>
                    <span className="text-red-500">
                      Set CLICKUP_TEAM_ID={t.id} in .env.local
                    </span>
                  </div>
                ))}
                <p className="text-xs text-red-500 mt-2">
                  After updating .env.local, restart the dev server.
                </p>
              </div>
            )}
            {discoveredTeams.length === 0 && (
              <p className="text-xs text-red-500">
                Check that CLICKUP_API_TOKEN in .env.local is a valid personal
                API token (Settings &gt; Apps &gt; API Token in ClickUp).
              </p>
            )}
          </div>
        )}

        {clickupStatus === "connected" && step === "input" && (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-lg px-4 py-2.5 flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500" />
            <p className="text-xs text-green-700">
              ClickUp connected &mdash; {lists.length} list(s) available
            </p>
          </div>
        )}

        {/* ── Input Step ── */}
        {step === "input" && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">
                Browsing Activity (JSON)
              </label>
              <textarea
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                rows={18}
                className="w-full font-mono text-xs border border-zinc-300 rounded-lg p-3 bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:outline-none resize-y"
                placeholder='[{"domain": "...", "title": "...", "url": "...", "duration_minutes": 10}]'
              />
              {parseError && (
                <p className="text-sm text-red-600 mt-1">{parseError}</p>
              )}
              {apiError && (
                <p className="text-sm text-red-600 mt-1">{apiError}</p>
              )}
            </div>
            <button
              onClick={handleAnalyze}
              className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium transition"
            >
              Analyze Activity
            </button>

            {/* Recent PRs */}
            <RecentPRsSection lists={lists} />
          </div>
        )}

        {/* ── Analyzing Step ── */}
        {step === "analyzing" && (
          <div className="flex flex-col items-center justify-center py-20 space-y-4">
            <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
            <p className="text-sm text-zinc-500">
              Fetching GitHub PR details &amp; analyzing with AI...
            </p>
            <p className="text-xs text-zinc-400">
              GitHub PRs/issues in your history are enriched with real metadata
            </p>
          </div>
        )}

        {/* ── Matching Step ── */}
        {step === "matching" && (
          <div className="flex flex-col items-center justify-center py-20 space-y-4">
            <div className="w-8 h-8 border-4 border-green-200 border-t-green-600 rounded-full animate-spin" />
            <p className="text-sm text-zinc-500">
              Fetching ClickUp tasks from the past month and matching...
            </p>
          </div>
        )}

        {/* ── Results Step ── */}
        {step === "results" && analysisResult && (
          <div className="space-y-8">
            {/* Summary */}
            <section className="bg-white border border-zinc-200 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-zinc-700 mb-2">
                Summary
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                {analysisResult.summary}
              </p>
              <div className="flex flex-wrap gap-3 mt-3">
                {enrichmentInfo && enrichmentInfo.github_enriched > 0 && (
                  <span className="text-xs bg-zinc-100 text-zinc-600 rounded px-2 py-1">
                    {enrichmentInfo.github_enriched} GitHub PR(s) enriched
                  </span>
                )}
                {totalClickUpTasks > 0 && (
                  <span className="text-xs bg-zinc-100 text-zinc-600 rounded px-2 py-1">
                    Matched against {totalClickUpTasks} ClickUp tasks (30 days)
                  </span>
                )}
              </div>
            </section>

            {/* GitHub Enrichment Details */}
            {enrichmentInfo && enrichmentInfo.github_prs.length > 0 && (
              <section className="bg-zinc-900 border border-zinc-700 rounded-lg p-5 text-white">
                <h2 className="text-sm font-semibold mb-3">
                  GitHub PRs/Issues Detected
                </h2>
                <div className="space-y-2">
                  {enrichmentInfo.github_prs.map((pr, i) => (
                    <div
                      key={i}
                      className="bg-zinc-800 rounded p-3 space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-zinc-400">
                          {pr.repo}
                        </span>
                        {pr.labels.map((label) => (
                          <span
                            key={label}
                            className="text-xs bg-zinc-700 text-zinc-300 rounded px-1.5 py-0.5"
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                      <p className="text-sm font-medium">{pr.pr_title}</p>
                      {pr.linked_issues.length > 0 && (
                        <p className="text-xs text-zinc-400">
                          Linked: {pr.linked_issues.join(", ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Sessions */}
            <section>
              <h2 className="text-sm font-semibold text-zinc-700 mb-3">
                Work Sessions ({analysisResult.sessions.length})
              </h2>
              <div className="grid gap-3">
                {analysisResult.sessions.map((session) => (
                  <div
                    key={session.id}
                    className="bg-white border border-zinc-200 rounded-lg p-4"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-sm font-medium text-zinc-800">
                        {session.label}
                      </h3>
                      <span className="text-xs text-zinc-400">
                        {session.total_minutes} min
                      </span>
                    </div>
                    <p className="text-sm text-zinc-500">{session.intent}</p>
                    <div className="mt-2 text-xs text-zinc-400">
                      {session.entries.length} browsing entries
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Tasks */}
            <section>
              <h2 className="text-sm font-semibold text-zinc-700 mb-3">
                Suggested Tasks ({analysisResult.tasks.length})
              </h2>
              <div className="grid gap-4">
                {analysisResult.tasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    autoMatches={matchMap[task.id] || []}
                    lists={lists}
                    onCreate={() => {}}
                    onTrack={handleStartTracking}
                  />
                ))}
              </div>
            </section>

            {/* Recommendations */}
            {analysisResult.recommendations.length > 0 && (
              <section className="bg-amber-50 border border-amber-200 rounded-lg p-5">
                <h2 className="text-sm font-semibold text-amber-800 mb-2">
                  Recommendations
                </h2>
                <ul className="list-disc list-inside text-sm text-amber-700 space-y-1">
                  {analysisResult.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
