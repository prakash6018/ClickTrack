# ClickTrack

Privacy-first tool that uses AI to convert browsing history into actionable ClickUp tasks and time-tracking suggestions.

## How It Works

1. Paste browsing history data (JSON) into the dashboard
2. AI analyzes the activity and infers work sessions and intent
3. Review suggested tasks with confidence indicators
4. Create tasks in ClickUp or link to existing ones
5. Optionally start/stop time tracking

No data is stored persistently. No background tracking. User approval is required before any ClickUp action.

## Setup

### Prerequisites

- Node.js 18+
- OpenAI API key
- ClickUp API token and team ID

### Install

```bash
npm install
```

### Configure

Copy the environment template and fill in your keys:

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```
OPENAI_API_KEY=sk-your-key-here
CLICKUP_API_TOKEN=pk_your-token-here
CLICKUP_TEAM_ID=your-team-id
```

**Getting your ClickUp API token:** Go to ClickUp Settings > Apps > API Token.

**Getting your ClickUp team ID:** Open ClickUp in a browser. The team ID is in the URL: `app.clickup.com/{team_id}/...`

### Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You'll be redirected to the dashboard.

## Usage

### Input Format

The dashboard accepts a JSON array of browsing entries:

```json
[
  {
    "domain": "github.com",
    "title": "Fix auth token refresh - PR #142",
    "url": "https://github.com/acme/api/pull/142",
    "duration_minutes": 25
  }
]
```

An example file is provided at `example-data.json`. The dashboard also pre-fills with sample data.

### AI Analysis

The AI will:
- Group entries into work sessions by topic/domain
- Infer what the user was working on
- Generate concrete task suggestions
- Classify each as "existing candidate" or "new task"
- Assign confidence levels (high/medium/low)
- Provide evidence from the actual browsing data

### ClickUp Integration

For each suggested task you can:
- **Search ClickUp** — find matching existing tasks by keywords
- **Link** — associate with an existing ClickUp task
- **Create** — create a new task in a selected ClickUp list
- **Track Time** — start a timer on a linked/created task

All actions require manual confirmation.

## Project Structure

```
app/
  page.tsx                          # Redirects to /dashboard
  dashboard/page.tsx                # Main UI
  api/
    analyze/route.ts                # POST: AI analysis endpoint
    clickup/
      search/route.ts               # POST: Search ClickUp tasks
      create/route.ts               # POST: Create ClickUp task
      lists/route.ts                # GET: Fetch ClickUp lists
      time-tracking/route.ts        # GET/POST/DELETE: Time tracking
lib/
  ai.ts                             # OpenAI integration + master prompt
  clickup.ts                        # ClickUp REST API wrapper
  taskMatcher.ts                    # Keyword-based task matching
types/
  task.ts                           # All TypeScript types
```

## Tech Stack

- **Next.js** (App Router) + TypeScript
- **Tailwind CSS** for styling
- **OpenAI API** (GPT-4o) for activity analysis
- **ClickUp REST API** for task management
- No database — in-memory/client-side only

## Privacy

- No background tracking or silent uploads
- Browsing data is only sent to OpenAI when you click "Analyze"
- OpenAI receives summarized data (domain, title, URL, duration)
- ClickUp tokens are server-side only (environment variables)
- Nothing is persisted after the page is closed
