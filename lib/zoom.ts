// Server-only: imported by API routes and server pages, never by client
// components (it reads the Zoom secrets and stored tokens).
//
// Two ways GAINS can reach Zoom, both optional:
//
// 1. "Connect Zoom" (preferred): a Zoom General app (user-managed OAuth)
//    the university's Zoom admin creates once, with redirect URL
//    <site>/api/zoom/callback and the scopes meeting:write:meeting,
//    meeting:read:list_past_instances, meeting:read:list_past_participants
//    and user:read:user. Env: ZOOM_OAUTH_CLIENT_ID, ZOOM_OAUTH_CLIENT_SECRET.
//    Each teacher signs in to Zoom once; GAINS stores their tokens in
//    zoom_connections (migration 0051, service role only) and can only act
//    on that teacher's own meetings.
// 2. Server-to-Server app (account-wide): ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID,
//    ZOOM_CLIENT_SECRET. Reaches any user by email, so its keys are far more
//    powerful; used only for teachers who haven't connected.
//
// With neither, pasting a class's Zoom link still works.

import { createAdminClient } from "./supabase/admin";

const API = "https://api.zoom.us/v2";
const TOKEN_URL = "https://zoom.us/oauth/token";

export class ZoomError extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}

export function zoomAccountConfigured(): boolean {
  return !!(process.env.ZOOM_ACCOUNT_ID && process.env.ZOOM_CLIENT_ID && process.env.ZOOM_CLIENT_SECRET);
}

export function zoomOAuthConfigured(): boolean {
  return !!(process.env.ZOOM_OAUTH_CLIENT_ID && process.env.ZOOM_OAUTH_CLIENT_SECRET);
}

// Either way of reaching Zoom is set up.
export function zoomConfigured(): boolean {
  return zoomAccountConfigured() || zoomOAuthConfigured();
}

function basic(id: string, secret: string): string {
  return `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
}

// ---- Server-to-Server (account) token -------------------------------------

let accountToken: { token: string; expires: number } | null = null;

async function getAccountToken(): Promise<string> {
  if (accountToken && accountToken.expires > Date.now() + 60_000) return accountToken.token;
  const res = await fetch(
    `${TOKEN_URL}?grant_type=account_credentials&account_id=${encodeURIComponent(process.env.ZOOM_ACCOUNT_ID!)}`,
    {
      method: "POST",
      headers: { Authorization: basic(process.env.ZOOM_CLIENT_ID!, process.env.ZOOM_CLIENT_SECRET!) },
      cache: "no-store",
    },
  );
  if (!res.ok) throw new ZoomError(`Zoom sign-in failed (${res.status}). Check the Zoom app's credentials.`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  accountToken = { token: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return data.access_token;
}

// ---- Connect Zoom (per teacher) -------------------------------------------

export function zoomRedirectUri(origin: string): string {
  return `${(process.env.APP_URL || origin).replace(/\/$/, "")}/api/zoom/callback`;
}

export function zoomAuthorizeUrl(origin: string, state: string): string {
  const q = new URLSearchParams({
    response_type: "code",
    client_id: process.env.ZOOM_OAUTH_CLIENT_ID!,
    redirect_uri: zoomRedirectUri(origin),
    state,
  });
  return `https://zoom.us/oauth/authorize?${q}`;
}

type TokenResponse = { access_token: string; refresh_token: string; expires_in: number; scope?: string };

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: basic(process.env.ZOOM_OAUTH_CLIENT_ID!, process.env.ZOOM_OAUTH_CLIENT_SECRET!),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(params),
    cache: "no-store",
  });
  if (!res.ok) throw new ZoomError(`Zoom sign-in failed (${res.status}). Try connecting Zoom again.`, 401);
  return (await res.json()) as TokenResponse;
}

// Finishes "Connect Zoom": trades the code for tokens and stores them.
export async function completeZoomConnection(teacherId: string, code: string, origin: string): Promise<string | null> {
  const t = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: zoomRedirectUri(origin) });
  const me = await fetch(`${API}/users/me`, { headers: { Authorization: `Bearer ${t.access_token}` }, cache: "no-store" });
  if (!me.ok) throw new ZoomError("Connected, but couldn't read your Zoom profile.", 502);
  const user = (await me.json()) as { id: string; email?: string };
  const { error } = await createAdminClient()
    .from("zoom_connections")
    .upsert(
      {
        teacher_id: teacherId,
        zoom_user_id: user.id,
        zoom_email: user.email ?? null,
        access_token: t.access_token,
        refresh_token: t.refresh_token,
        expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
        scope: t.scope ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "teacher_id" },
    );
  if (error) throw new ZoomError("Couldn't save your Zoom connection.", 500);
  return user.email ?? null;
}

type Connection = { teacher_id: string; zoom_email: string | null; access_token: string; refresh_token: string; expires_at: string };

async function connectionFor(teacherId: string): Promise<Connection | null> {
  const { data } = await createAdminClient()
    .from("zoom_connections")
    .select("teacher_id, zoom_email, access_token, refresh_token, expires_at")
    .eq("teacher_id", teacherId)
    .maybeSingle();
  return (data as Connection | null) ?? null;
}

// "Connected as …" for the teacher's own screens.
export async function zoomConnectionEmail(teacherId: string): Promise<{ connected: boolean; email: string | null }> {
  if (!zoomOAuthConfigured()) return { connected: false, email: null };
  const c = await connectionFor(teacherId);
  return { connected: !!c, email: c?.zoom_email ?? null };
}

export async function disconnectZoom(teacherId: string): Promise<void> {
  const admin = createAdminClient();
  const c = await connectionFor(teacherId);
  if (c && zoomOAuthConfigured()) {
    // Best effort: also revoke the token at Zoom.
    await fetch(`https://zoom.us/oauth/revoke?token=${encodeURIComponent(c.access_token)}`, {
      method: "POST",
      headers: { Authorization: basic(process.env.ZOOM_OAUTH_CLIENT_ID!, process.env.ZOOM_OAUTH_CLIENT_SECRET!) },
    }).catch(() => {});
  }
  await admin.from("zoom_connections").delete().eq("teacher_id", teacherId);
}

async function userToken(c: Connection): Promise<string> {
  if (Date.parse(c.expires_at) > Date.now() + 60_000) return c.access_token;
  // Zoom refresh tokens are single-use: store the new pair right away.
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: c.refresh_token });
  await createAdminClient()
    .from("zoom_connections")
    .update({
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("teacher_id", c.teacher_id);
  return t.access_token;
}

// ---- Calls on behalf of a teacher -----------------------------------------

export type ZoomAuth = { token: () => Promise<string>; host: string; mode: "user" | "account" };

// How GAINS reaches Zoom for this teacher: their own connection first,
// else the account-wide app (finding them by email), else null.
export async function zoomFor(teacherId: string, teacherEmail: string | null | undefined): Promise<ZoomAuth | null> {
  if (zoomOAuthConfigured()) {
    const c = await connectionFor(teacherId);
    if (c) return { token: () => userToken(c), host: "me", mode: "user" };
  }
  if (zoomAccountConfigured() && teacherEmail) {
    return { token: getAccountToken, host: encodeURIComponent(teacherEmail), mode: "account" };
  }
  return null;
}

async function zoom<T>(auth: ZoomAuth, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await auth.token()}`, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    if (res.status === 404 && path.startsWith("/users/") && auth.mode === "account") {
      throw new ZoomError("Your school email isn't a user in the university's Zoom account.", 404);
    }
    if (res.status === 401 && auth.mode === "user") {
      throw new ZoomError("Your Zoom connection has expired. Connect Zoom again in your Profile.", 401);
    }
    throw new ZoomError(body.message ? `Zoom: ${body.message}` : `Zoom request failed (${res.status}).`, res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

// A recurring meeting with no fixed time (type 3): one link for the whole
// semester, hosted by the teacher's own Zoom user.
export async function createClassMeeting(auth: ZoomAuth, topic: string): Promise<{ id: string; joinUrl: string }> {
  const m = await zoom<{ id: number; join_url: string }>(auth, `/users/${auth.host}/meetings`, {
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

export async function pastInstances(auth: ZoomAuth, meetingId: string): Promise<ZoomInstance[]> {
  const data = await zoom<{ meetings?: { uuid: string; start_time: string }[] }>(
    auth,
    `/past_meetings/${encodeURIComponent(meetingId)}/instances`,
  );
  return (data.meetings ?? []).map((m) => ({ uuid: m.uuid, startTime: m.start_time }));
}

export type ZoomReportParticipant = { name: string; email: string | null; joinTime: string; leaveTime: string | null };

type RawParticipant = { name: string; user_email?: string; join_time?: string; leave_time?: string };

async function pagedParticipants(auth: ZoomAuth, base: string): Promise<ZoomReportParticipant[]> {
  const out: ZoomReportParticipant[] = [];
  let next = "";
  for (let page = 0; page < 20; page++) {
    const data = await zoom<{ participants?: RawParticipant[]; next_page_token?: string }>(
      auth,
      `${base}?page_size=300${next ? `&next_page_token=${next}` : ""}`,
    );
    for (const p of data.participants ?? []) {
      if (!p.join_time) continue;
      out.push({ name: p.name, email: p.user_email || null, joinTime: p.join_time, leaveTime: p.leave_time ?? null });
    }
    if (!data.next_page_token) break;
    next = encodeURIComponent(data.next_page_token);
  }
  return out;
}

// Everyone who joined one meeting instance, with join and leave times
// (ready a few minutes after the meeting ends). Uses the host's own "past
// meeting participants" list (scope meeting:read:list_past_participants,
// available to user-managed apps); the account-level participant report
// (report:read:list_meeting_participants) only if that one is refused.
export async function instanceParticipants(auth: ZoomAuth, uuid: string): Promise<ZoomReportParticipant[]> {
  try {
    return await pagedParticipants(auth, `/past_meetings/${encodeUuid(uuid)}/participants`);
  } catch (err) {
    if (err instanceof ZoomError && (err.status === 400 || err.status === 401 || err.status === 403)) {
      return pagedParticipants(auth, `/report/meetings/${encodeUuid(uuid)}/participants`);
    }
    throw err;
  }
}

// The school's calendar date of a UTC time (the school is UTC+8; see
// CLAUDE.md on never trusting the server's own date).
export function schoolDate(iso: string): string {
  return new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(0, 10);
}
