// ── Browsing Activity Input ──

export interface BrowsingEntry {
  domain: string;
  title: string;
  url: string;
  duration_minutes: number;
}

// ── GitHub Enrichment ──

export interface GitHubPR {
  url: string;
  number: number;
  title: string;
  body: string;
  state: string;
  merged: boolean;
  repo: string;
  labels: string[];
  linked_issues: string[];
  changed_files: string[];
  head_branch: string;
  created_at: string;
  updated_at: string;
}

export interface EnrichedBrowsingEntry extends BrowsingEntry {
  github_pr?: GitHubPR;
}

// ── AI Analysis Output ──

export interface AnalysisResult {
  summary: string;
  sessions: WorkSession[];
  tasks: SuggestedTask[];
  recommendations: string[];
}

export interface WorkSession {
  id: string;
  label: string;
  intent: string;
  entries: BrowsingEntry[];
  total_minutes: number;
}

export interface SuggestedTask {
  id: string;
  title: string;
  description: string;
  classification: "existing_candidate" | "new_task";
  confidence: "high" | "medium" | "low";
  evidence: string[];
  search_keywords: string[];
  estimated_effort_minutes: number;
  session_id: string;
}

// ── ClickUp Types ──

export interface ClickUpTask {
  id: string;
  name: string;
  description: string;
  status: { status: string };
  url: string;
  list: { id: string; name: string };
  date_created: string;
}

export interface ClickUpCreatePayload {
  name: string;
  description: string;
  list_id: string;
  tags?: string[];
  time_estimate?: number;
}

export interface ClickUpTimeEntry {
  id: string;
  task: { id: string; name: string };
  start: string;
  end?: string;
  duration: string;
}

// ── API Request/Response Types ──

export interface AnalyzeRequest {
  entries: BrowsingEntry[];
}

export interface AnalyzeResponse {
  success: boolean;
  data?: AnalysisResult;
  error?: string;
}

export interface ClickUpSearchRequest {
  keywords: string[];
}

export interface ClickUpSearchResponse {
  success: boolean;
  tasks?: ClickUpTask[];
  error?: string;
}

export interface ClickUpCreateRequest {
  name: string;
  description: string;
  list_id: string;
  tags?: string[];
  time_estimate_minutes?: number;
}

export interface ClickUpCreateResponse {
  success: boolean;
  task?: ClickUpTask;
  error?: string;
}

export interface TimeTrackingStartRequest {
  task_id: string;
}

export interface TimeTrackingStopRequest {
  task_id: string;
}

export interface TimeTrackingResponse {
  success: boolean;
  entry?: ClickUpTimeEntry;
  error?: string;
}

// ── Match Types ──

export interface ScoreBreakdown {
  keyword_score: number;
  title_similarity: number;
  bigram_similarity: number;
  evidence_url_match: number;
  matched_keywords: string[];
  matched_title_words: string[];
}

export interface ScoredMatch {
  clickup_task: ClickUpTask;
  score: number;
  breakdown: ScoreBreakdown;
}

export interface MatchResult {
  suggested_task: SuggestedTask;
  matches: ScoredMatch[];
}

export interface MatchResponse {
  success: boolean;
  total_clickup_tasks?: number;
  results?: MatchResult[];
  error?: string;
}

// ── Dashboard UI State ──

export type DashboardStep = "input" | "analyzing" | "matching" | "results";

export interface TaskAction {
  task_id: string;
  action: "create" | "link" | "track";
  clickup_task_id?: string;
}
