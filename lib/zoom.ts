// Server-only: imported by API routes, never by client components (it reads
// the Zoom secret).
// The university's Zoom account, through a Server-to-Server OAuth app its
// Zoom admin creates (Zoom Marketplace -> Develop -> Server-to-Server
// OAuth) with the scopes meeting:write:admin, meeting:read:admin,
// user:read:admin and report:read:admin. Its three values go in Vercel's
// environment variables (ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID,
// ZOOM_CLIENT_SECRET), never in the code. Without them every Zoom feature
// that needs the API stays hidden; pasting a class's Zoom link still works.

const API = "https://api.zoom.us/v2";

export function zoomConfigured(): boolean {
  return !!(process.env.ZOOM_ACCOUNT_ID && process.env.ZOOM_CLIENT_ID && process.env.ZOOM_CLIENT_SECRET);
}

let cached: { token: string; expires: number } | null = null;

async function accessToken(): Promise<string> {
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;
  const basic = Buffer.from(`${process.env.ZOOM_CLIENT_ID}:${process.env.ZOOM_CLIENT_SECRET}`).toString("base64");
  const res = await fetch(
    `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(process.env.ZOOM_ACCOUNT_ID!)}`,
    { method: "POST", headers: { Authorization: `Basic ${basic}` }, cache: "no-store" },
  );
  if (!res.ok) throw new ZoomError(`Zoom sign-in failed (${res.status}). Check the Zoom app's credentials.`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return data.access_token;
}

export class ZoomError extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}

async function zoom<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string; code?: number };
    if (res.status === 404 && path.startsWith("/users/")) {
      throw new ZoomError("Your school email isn't a user in the university's Zoom account.", 404);
    }
    throw new ZoomError(body.message ? `Zoom: ${body.message}` : `Zoom request failed (${res.status}).`, res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

// A recurring meeting with no fixed time (type 3): one link for the whole
// semester, hosted by the teacher's own Zoom user (found by email).
export async function createClassMeeting(hostEmail: string, topic: string): Promise<{ id: string; joinUrl: string }> {
  const m = await zoom<{ id: number; join_url: string }>(`/users/${encodeURIComponent(hostEmail)}/meetings`, {
    method: "POST",
    body: JSON.stringify({
      topic: topic.slice(0, 200),
      type: 3,
      settings: { join_before_host: false, waiting_room: true, mute_upon_entry: true },
    }),
  });
  return { id: String(m.id), joinUrl: m.join_url };
}

// Zoom wants a meeting instance's UUID encoded twice when it starts with
// "/" or contains "//".
function encodeUuid(uuid: string): string {
  const once = encodeURIComponent(uuid);
  return uuid.startsWith("/") || uuid.includes("//") ? encodeURIComponent(once) : once;
}

export type ZoomInstance = { uuid: string; startTime: string };

export async function pastInstances(meetingId: string): Promise<ZoomInstance[]> {
  const data = await zoom<{ meetings?: { uuid: string; start_time: string }[] }>(
    `/past_meetings/${encodeURIComponent(meetingId)}/instances`,
  );
  return (data.meetings ?? []).map((m) => ({ uuid: m.uuid, startTime: m.start_time }));
}

export type ZoomReportParticipant = { name: string; email: string | null; joinTime: string; leaveTime: string | null };

// Everyone who joined one meeting instance (Business plans and up; the
// report is ready a few minutes after the meeting ends).
export async function instanceParticipants(uuid: string): Promise<ZoomReportParticipant[]> {
  const out: ZoomReportParticipant[] = [];
  let next = "";
  for (let page = 0; page < 20; page++) {
    const data = await zoom<{
      participants?: { name: string; user_email?: string; join_time: string; leave_time?: string }[];
      next_page_token?: string;
    }>(`/report/meetings/${encodeUuid(uuid)}/participants?page_size=300${next ? `&next_page_token=${next}` : ""}`);
    for (const p of data.participants ?? []) {
      out.push({ name: p.name, email: p.user_email || null, joinTime: p.join_time, leaveTime: p.leave_time ?? null });
    }
    if (!data.next_page_token) break;
    next = encodeURIComponent(data.next_page_token);
  }
  return out;
}

// The school's calendar date of a UTC time (the school is UTC+8; see
// CLAUDE.md on never trusting the server's own date).
export function schoolDate(iso: string): string {
  return new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(0, 10);
}
