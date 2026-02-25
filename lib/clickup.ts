import {
  ClickUpTask,
  ClickUpCreatePayload,
  ClickUpTimeEntry,
} from "@/types/task";

const CLICKUP_API = "https://api.clickup.com/api/v2";

function getHeaders(): HeadersInit {
  const token = process.env.CLICKUP_API_TOKEN;
  if (!token) {
    throw new Error("CLICKUP_API_TOKEN environment variable is not set");
  }
  return {
    Authorization: token,
    "Content-Type": "application/json",
  };
}

function getTeamId(): string {
  const teamId = process.env.CLICKUP_TEAM_ID;
  if (!teamId) {
    throw new Error("CLICKUP_TEAM_ID environment variable is not set");
  }
  return teamId;
}

// ── Fetch All Tasks for the Past Month (paginated) ──

export async function fetchMonthTasks(): Promise<ClickUpTask[]> {
  const teamId = getTeamId();
  const headers = getHeaders();

  // 30 days ago in ms
  const since = Date.now() - 30 * 24 * 60 * 60 * 1000;

  const allTasks: ClickUpTask[] = [];
  let page = 0;
  const maxPages = 20; // safety cap: 20 pages * 100 tasks = 2000 tasks max

  while (page < maxPages) {
    const url = new URL(`${CLICKUP_API}/team/${teamId}/task`);
    url.searchParams.set("page", String(page));
    url.searchParams.set("include_closed", "true");
    url.searchParams.set("subtasks", "true");
    url.searchParams.set("date_created_gt", String(since));
    url.searchParams.set("order_by", "created");

    const res = await fetch(url.toString(), { headers });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`ClickUp API error (${res.status}): ${body}`);
    }

    const data = await res.json();
    const tasks: ClickUpTask[] = data.tasks || [];

    if (tasks.length === 0) break;

    allTasks.push(...tasks);

    // ClickUp returns up to 100 per page; fewer means last page
    if (tasks.length < 100) break;
    page++;
  }

  return allTasks;
}

// ── Search Tasks (keyword filter on cached pool) ──

export async function searchTasks(keywords: string[]): Promise<ClickUpTask[]> {
  const allTasks = await fetchMonthTasks();
  return filterByKeywords(allTasks, keywords);
}

export function filterByKeywords(
  tasks: ClickUpTask[],
  keywords: string[]
): ClickUpTask[] {
  const lowerKeywords = keywords.map((k) => k.toLowerCase());
  return tasks.filter((task: ClickUpTask) => {
    const name = task.name.toLowerCase();
    const desc = (task.description || "").toLowerCase();
    return lowerKeywords.some((kw) => name.includes(kw) || desc.includes(kw));
  });
}

// ── Create Task ──

export async function createTask(
  payload: ClickUpCreatePayload
): Promise<ClickUpTask> {
  const url = `${CLICKUP_API}/list/${payload.list_id}/task`;

  const body: Record<string, unknown> = {
    name: payload.name,
    description: payload.description,
  };

  if (payload.tags?.length) {
    body.tags = payload.tags;
  }
  if (payload.time_estimate) {
    body.time_estimate = payload.time_estimate; // milliseconds
  }

  const res = await fetch(url, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`ClickUp create task error (${res.status}): ${errBody}`);
  }

  return res.json();
}

// ── Time Tracking ──

export async function startTimeTracking(
  taskId: string
): Promise<ClickUpTimeEntry> {
  const teamId = getTeamId();
  const url = `${CLICKUP_API}/team/${teamId}/time_entries/start`;

  const res = await fetch(url, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ tid: taskId }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(
      `ClickUp start time tracking error (${res.status}): ${errBody}`
    );
  }

  const data = await res.json();
  return data.data;
}

export async function stopTimeTracking(): Promise<ClickUpTimeEntry> {
  const teamId = getTeamId();
  const url = `${CLICKUP_API}/team/${teamId}/time_entries/stop`;

  const res = await fetch(url, {
    method: "POST",
    headers: getHeaders(),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(
      `ClickUp stop time tracking error (${res.status}): ${errBody}`
    );
  }

  const data = await res.json();
  return data.data;
}

// ── Get Lists (for task creation UI) ──

export async function getLists(): Promise<
  { id: string; name: string; space: { id: string; name: string } }[]
> {
  const teamId = getTeamId();

  // First get spaces
  const spacesRes = await fetch(`${CLICKUP_API}/team/${teamId}/space`, {
    headers: getHeaders(),
  });

  if (!spacesRes.ok) {
    throw new Error(`ClickUp get spaces error (${spacesRes.status})`);
  }

  const spacesData = await spacesRes.json();
  const spaces: { id: string; name: string }[] = spacesData.spaces || [];

  const allLists: {
    id: string;
    name: string;
    space: { id: string; name: string };
  }[] = [];

  // Get folders and folderless lists for each space
  for (const space of spaces) {
    // Folderless lists
    const listsRes = await fetch(
      `${CLICKUP_API}/space/${space.id}/list`,
      { headers: getHeaders() }
    );
    if (listsRes.ok) {
      const listsData = await listsRes.json();
      for (const list of listsData.lists || []) {
        allLists.push({ id: list.id, name: list.name, space });
      }
    }

    // Folders
    const foldersRes = await fetch(
      `${CLICKUP_API}/space/${space.id}/folder`,
      { headers: getHeaders() }
    );
    if (foldersRes.ok) {
      const foldersData = await foldersRes.json();
      for (const folder of foldersData.folders || []) {
        for (const list of folder.lists || []) {
          allLists.push({ id: list.id, name: `${folder.name} / ${list.name}`, space });
        }
      }
    }
  }

  return allLists;
}

// ── Get Current Time Entry ──

export async function getCurrentTimeEntry(): Promise<ClickUpTimeEntry | null> {
  const teamId = getTeamId();
  const url = `${CLICKUP_API}/team/${teamId}/time_entries/current`;

  const res = await fetch(url, { headers: getHeaders() });

  if (!res.ok) {
    return null;
  }

  const data = await res.json();
  return data.data || null;
}
