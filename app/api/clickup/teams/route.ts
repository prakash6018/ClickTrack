import { NextResponse } from "next/server";

const CLICKUP_API = "https://api.clickup.com/api/v2";

export async function GET() {
  try {
    const token = process.env.CLICKUP_API_TOKEN;
    if (!token) {
      return NextResponse.json(
        { success: false, error: "CLICKUP_API_TOKEN not set" },
        { status: 500 }
      );
    }

    const res = await fetch(`${CLICKUP_API}/team`, {
      headers: {
        Authorization: token,
        "Content-Type": "application/json",
      },
    });

    if (!res.ok) {
      const body = await res.text();
      return NextResponse.json(
        { success: false, error: `ClickUp API error (${res.status}): ${body}` },
        { status: res.status }
      );
    }

    const data = await res.json();
    const teams = (data.teams || []).map(
      (t: { id: string; name: string }) => ({
        id: t.id,
        name: t.name,
      })
    );

    return NextResponse.json({ success: true, teams });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
