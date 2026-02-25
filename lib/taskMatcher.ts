import { SuggestedTask, ClickUpTask } from "@/types/task";

export interface MatchResult {
  suggested_task: SuggestedTask;
  matches: ScoredMatch[];
}

export interface ScoredMatch {
  clickup_task: ClickUpTask;
  score: number; // 0-100 normalized
  breakdown: ScoreBreakdown;
}

interface ScoreBreakdown {
  keyword_score: number;
  title_similarity: number;
  bigram_similarity: number;
  evidence_url_match: number;
  matched_keywords: string[];
  matched_title_words: string[];
}

// ── Stop words to ignore in similarity comparisons ──

const STOP_WORDS = new Set([
  "the", "a", "an", "is", "are", "was", "were", "be", "been", "being",
  "have", "has", "had", "do", "does", "did", "will", "would", "could",
  "should", "may", "might", "shall", "can", "need", "must", "and", "or",
  "but", "if", "then", "else", "when", "up", "out", "on", "off", "over",
  "under", "again", "further", "once", "for", "to", "from", "by", "with",
  "about", "into", "through", "during", "before", "after", "above", "below",
  "of", "at", "in", "not", "no", "nor", "so", "too", "very", "just",
  "that", "this", "it", "its", "as", "than",
]);

// ── Utility: Extract meaningful words ──

function extractWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

// ── Utility: Generate character bigrams ──

function bigrams(text: string): Set<string> {
  const clean = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const set = new Set<string>();
  for (let i = 0; i < clean.length - 1; i++) {
    set.add(clean.slice(i, i + 2));
  }
  return set;
}

// ── Utility: Dice coefficient on bigrams (0-1) ──

function bigramSimilarity(a: string, b: string): number {
  const biA = bigrams(a);
  const biB = bigrams(b);
  if (biA.size === 0 || biB.size === 0) return 0;

  let intersection = 0;
  for (const bg of biA) {
    if (biB.has(bg)) intersection++;
  }

  return (2 * intersection) / (biA.size + biB.size);
}

// ── Utility: Word overlap ratio (0-1) ──

function wordOverlap(wordsA: string[], wordsB: string[]): number {
  if (wordsA.length === 0 || wordsB.length === 0) return 0;
  const setB = new Set(wordsB);
  const matched = wordsA.filter((w) => setB.has(w));
  // Jaccard-like: shared / smaller set
  return matched.length / Math.min(wordsA.length, wordsB.length);
}

// ── Utility: Check if any evidence URL domain matches task text ──

function evidenceUrlScore(
  evidence: string[],
  taskText: string
): number {
  const lower = taskText.toLowerCase();
  let score = 0;

  for (const ev of evidence) {
    // Extract domain-like or path-like identifiers from evidence
    // e.g., "github.com/acme/api/pull/142" → look for "acme", "api", "pull", "142"
    const urlMatch = ev.match(/https?:\/\/[^\s]+/);
    if (urlMatch) {
      const parts = urlMatch[0]
        .replace(/https?:\/\//, "")
        .split(/[/\-_.?&#=]+/)
        .filter((p) => p.length > 2);
      for (const part of parts) {
        if (lower.includes(part.toLowerCase())) {
          score += 1;
        }
      }
    }

    // Check if issue/PR numbers appear (e.g., "#142", "ACME-234")
    const ticketPatterns = ev.match(/#\d+|[A-Z]+-\d+/g);
    if (ticketPatterns) {
      for (const ticket of ticketPatterns) {
        if (lower.includes(ticket.toLowerCase())) {
          score += 3; // Strong signal
        }
      }
    }

    // Check for GitHub repo references (e.g., "acme/api")
    const repoMatch = ev.match(/github\.com\/([^/]+\/[^/]+)/);
    if (repoMatch) {
      const repoName = repoMatch[1].toLowerCase();
      const [owner, repo] = repoName.split("/");
      if (lower.includes(repoName)) score += 3;
      else if (lower.includes(repo)) score += 2;
      else if (lower.includes(owner)) score += 1;
    }

    // Check for PR number patterns like "PR #142" or "pull/142"
    const prNumMatch = ev.match(/(?:pull|pr)\s*[#/]?(\d+)/i);
    if (prNumMatch) {
      const prNum = prNumMatch[1];
      if (lower.includes(`#${prNum}`) || lower.includes(prNum)) {
        score += 3;
      }
    }
  }

  return Math.min(score, 10); // Cap at 10
}

// ── Main Matcher ──

/**
 * Scores how well each ClickUp task matches a suggested task using multiple signals:
 * 1. Keyword matching (from AI search_keywords)
 * 2. Title word overlap
 * 3. Bigram similarity (fuzzy)
 * 4. Evidence URL/ticket matching
 *
 * Returns a normalized 0-100 score. Only tasks with score > 0 are included.
 * Results sorted by score descending, capped at top 5.
 */
export function matchTasks(
  suggested: SuggestedTask,
  clickupTasks: ClickUpTask[]
): MatchResult {
  const matches: ScoredMatch[] = [];
  const suggestedTitleWords = extractWords(suggested.title);
  const suggestedDescWords = extractWords(suggested.description);

  for (const cuTask of clickupTasks) {
    const cuName = cuTask.name;
    const cuDesc = cuTask.description || "";
    const cuNameLower = cuName.toLowerCase();
    const cuText = `${cuNameLower} ${cuDesc.toLowerCase()}`;
    const cuTitleWords = extractWords(cuName);

    // ── Signal 1: Keyword matching (0-30 points) ──
    const matched_keywords: string[] = [];
    let keywordRaw = 0;
    for (const keyword of suggested.search_keywords) {
      const kw = keyword.toLowerCase();
      if (cuText.includes(kw)) {
        matched_keywords.push(keyword);
        // Title match worth more
        keywordRaw += cuNameLower.includes(kw) ? 3 : 1;
      }
    }
    const keyword_score = Math.min(
      30,
      suggested.search_keywords.length > 0
        ? (keywordRaw / (suggested.search_keywords.length * 3)) * 30
        : 0
    );

    // ── Signal 2: Title word overlap (0-30 points) ──
    const matched_title_words: string[] = [];
    const cuTitleSet = new Set(cuTitleWords);
    for (const w of suggestedTitleWords) {
      if (cuTitleSet.has(w)) matched_title_words.push(w);
    }
    const titleOverlap = wordOverlap(suggestedTitleWords, cuTitleWords);
    // Also check suggested desc words against ClickUp title
    const descOverlap = wordOverlap(suggestedDescWords, cuTitleWords);
    const title_similarity = Math.min(30, Math.max(titleOverlap, descOverlap * 0.7) * 30);

    // ── Signal 3: Bigram fuzzy similarity (0-20 points) ──
    const bigramScore = bigramSimilarity(
      `${suggested.title} ${suggested.description}`,
      `${cuName} ${cuDesc}`
    );
    const bigram_similarity = bigramScore * 20;

    // ── Signal 4: Evidence URL/ticket matching (0-20 points) ──
    const evidence_url_match = Math.min(
      20,
      evidenceUrlScore(suggested.evidence, cuText) * 2
    );

    const total = keyword_score + title_similarity + bigram_similarity + evidence_url_match;
    const score = Math.round(total);

    if (score > 5) {
      matches.push({
        clickup_task: cuTask,
        score,
        breakdown: {
          keyword_score: Math.round(keyword_score),
          title_similarity: Math.round(title_similarity),
          bigram_similarity: Math.round(bigram_similarity),
          evidence_url_match: Math.round(evidence_url_match),
          matched_keywords,
          matched_title_words,
        },
      });
    }
  }

  matches.sort((a, b) => b.score - a.score);

  return { suggested_task: suggested, matches: matches.slice(0, 5) };
}

/**
 * Bulk match: run matchTasks for each suggested task against the same pool.
 */
export function matchAllTasks(
  suggestedTasks: SuggestedTask[],
  clickupTasks: ClickUpTask[]
): MatchResult[] {
  return suggestedTasks.map((st) => matchTasks(st, clickupTasks));
}
