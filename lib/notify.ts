import nodemailer, { type Transporter } from "nodemailer";
import type { Period } from "./types";
export { normalizeEmail } from "./email";

// Student emails, adapted from the Queen of Smiles booking notices
// (queensmile/notify.py): plain-text messages over SMTP, configured only by
// SMTP_* environment variables. Without SMTP_HOST nothing is sent -- the
// message is printed to the server log instead (status "logged"), so the
// feature works end to end before email is set up.
//
// The email deliberately carries no grade: a mistyped address would
// otherwise hand a student's grade to a stranger. It only says the grade is
// out and points to /student, where the student code gates the actual number.

const PERIOD_LABEL: Record<Period, string> = {
  prelim: "Prelim",
  midterm: "Midterm",
  finals: "Finals",
};

// "Dela Cruz, Juan M." -> "Juan"; names without a comma are used as they are.
export function firstNameOf(studentName: string): string {
  const [last, rest] = studentName.split(",", 2);
  const given = (rest ?? last).trim().split(/\s+/);
  // Drop a trailing middle initial ("M.").
  if (given.length > 1 && /^[A-Za-z]\.$/.test(given[given.length - 1])) given.pop();
  return given.join(" ") || studentName.trim();
}

export function renderGradeReleaseEmail({
  studentName,
  className,
  period,
  portalUrl,
}: {
  studentName: string;
  className: string;
  period: Period;
  portalUrl: string;
}) {
  const term = PERIOD_LABEL[period];
  const subject = `Your ${term} grade is posted: ${className}`;
  const body = [
    `Hello ${firstNameOf(studentName)},`,
    "",
    `Your teacher has posted your ${term} grade for ${className}.`,
    "",
    `To see it, open ${portalUrl.replace(/\/$/, "")}/student and enter your student code.`,
    "",
    "This is an automated message from GAINS. Please don't reply to this email.",
  ].join("\n");
  return { subject, body };
}

// "You're one absence from FA" reminder a teacher sends from the class
// page. Like the grade email it carries no numbers: a mistyped address
// shouldn't tell a stranger someone's attendance.
export function renderFaReminderEmail({
  studentName,
  className,
  portalUrl,
}: {
  studentName: string;
  className: string;
  portalUrl: string;
}) {
  const subject = `Attendance reminder: ${className}`;
  const base = portalUrl.replace(/\/$/, "");
  const greeting = `Hello ${firstNameOf(studentName)},`;
  const reminder = `Your teacher in ${className} is reminding you that you're close to the absence limit. One more absence could mean failure due to absences (FA).`;
  const footer = "This is an automated message from GAINS. Please don't reply to this email.";
  const body = [
    greeting,
    "",
    reminder,
    "",
    `Please attend your next classes. If you were absent for a valid reason, you can send an excuse letter in the student portal: ${base}/student`,
    "",
    footer,
  ].join("\n");
  // Same words, with Tarsi's "Heads up" pose on top (public/tarsi/heads-up.png).
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f6f8;font-family:Arial,Helvetica,sans-serif;color:#1c2333">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:14px;padding:28px">
<tr><td align="center"><img src="${escapeHtml(base)}/tarsi/heads-up.png" width="110" height="124" alt="Tarsi, the GAINS mascot, looking worried" style="display:block;border:0"></td></tr>
<tr><td style="padding-top:16px;font-size:16px;line-height:1.5">
<p style="margin:0 0 12px">${escapeHtml(greeting)}</p>
<p style="margin:0 0 12px">${escapeHtml(reminder)}</p>
<p style="margin:0 0 20px">Please attend your next classes. If you were absent for a valid reason, you can send an excuse letter in the student portal.</p>
<p style="margin:0 0 20px"><a href="${escapeHtml(base)}/student" style="display:inline-block;background:#14213d;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">Open the student portal</a></p>
<p style="margin:0;font-size:12px;color:#5b6472">${escapeHtml(footer)}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject, body, html };
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function smtpConfigured(): boolean {
  return !!process.env.SMTP_HOST;
}

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      // Port 465 is implicit TLS; 587 upgrades with STARTTLS (Gmail's default).
      secure: port === 465,
      requireTLS: process.env.SMTP_STARTTLS !== "0" && port !== 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD ?? "" }
        : undefined,
      pool: true,
      maxConnections: 3,
    });
  }
  return transporter;
}

export type DeliveryResult = { status: "sent" | "logged" | "failed"; error?: string };

export async function deliver(recipient: string, subject: string, body: string, html?: string): Promise<DeliveryResult> {
  if (!smtpConfigured()) {
    console.log(`\n[email] To: ${recipient}\n[email] Subject: ${subject}\n${body}\n`);
    return { status: "logged" };
  }
  try {
    await getTransporter().sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: recipient,
      subject,
      text: body,
      ...(html ? { html } : {}),
    });
    return { status: "sent" };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(`[email] FAILED to ${recipient}: ${error}`);
    return { status: "failed", error };
  }
}
