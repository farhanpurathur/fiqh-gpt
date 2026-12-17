import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_ATTEMPTS = 5;

type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
};

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function getAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    throw new Error(
      "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Edge Function environment.",
    );
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function getSmtpConfig(admin: ReturnType<typeof getAdminClient>): Promise<SmtpConfig> {
  const { data, error } = await admin
    .from("app_settings")
    .select("value")
    .eq("key", "SMTP_CONFIG")
    .maybeSingle();

  if (error || !data?.value) {
    throw new Error("SMTP configuration is missing in app_settings.");
  }

  return JSON.parse(data.value) as SmtpConfig;
}

function createTransporter(cfg: SmtpConfig) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });
}

function generateSixDigitOtp(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100000 + (buf[0]! % 900000));
}

async function hashOtp(email: string, otp: string): Promise<string> {
  const payload = new TextEncoder().encode(`${email}:${otp}`);
  const digest = await crypto.subtle.digest("SHA-256", payload);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function findAuthUserByEmail(
  admin: ReturnType<typeof getAdminClient>,
  email: string,
): Promise<{ id: string; email_confirmed_at: string | null } | null> {
  const { data: profile } = await admin
    .from("profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle();

  if (profile?.id) {
    const { data } = await admin.auth.admin.getUserById(profile.id);
    if (data?.user) {
      return {
        id: data.user.id,
        email_confirmed_at: data.user.email_confirmed_at ?? null,
      };
    }
  }

  let page = 1;
  while (page <= 10) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    const users = data?.users ?? [];
    const match = users.find((u) => (u.email ?? "").toLowerCase() === email);
    if (match) {
      return {
        id: match.id,
        email_confirmed_at: match.email_confirmed_at ?? null,
      };
    }
    if (users.length < 200) break;
    page += 1;
  }

  return null;
}

async function sendOtpEmail(cfg: SmtpConfig, to: string, otp: string) {
  const transporter = createTransporter(cfg);
  await transporter.sendMail({
    from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
    to,
    subject: `${otp} is your FiqhGPT verification code`,
    text: [
      `Assalamu alaikum,`,
      ``,
      `Your FiqhGPT verification code is: ${otp}`,
      ``,
      `This code expires in 10 minutes. If you did not create a FiqhGPT account, you can ignore this email.`,
    ].join("\n"),
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #111827;">
        <h2 style="margin: 0 0 12px; font-size: 20px; font-weight: 600;">Verify your FiqhGPT email</h2>
        <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.5; color: #4b5563;">
          Enter the 6-digit verification code below to finish creating your account:
        </p>
        <div style="background: #f3f4f6; border-radius: 10px; padding: 16px; text-align: center; letter-spacing: 8px; font-size: 28px; font-weight: 700; color: #111827;">
          ${otp}
        </div>
        <p style="margin: 20px 0 0; font-size: 12px; line-height: 1.5; color: #6b7280;">
          This code expires in 10 minutes. If you didn't request this, you can safely ignore this email.
        </p>
      </div>
    `,
  });
}

async function issueAndSendOtp(
  admin: ReturnType<typeof getAdminClient>,
  email: string,
  userId: string,
) {
  const { data: existing } = await admin
    .from("signup_otps")
    .select("last_sent_at")
    .eq("email", email)
    .maybeSingle();

  if (existing?.last_sent_at) {
    const elapsed = Date.now() - new Date(existing.last_sent_at).getTime();
    if (elapsed < RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
      return json({ error: `Please wait ${waitSeconds}s before requesting another code.` }, 429);
    }
  }

  const otp = generateSixDigitOtp();
  const otpHash = await hashOtp(email, otp);
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + OTP_TTL_MS).toISOString();

  const { error: upsertError } = await admin.from("signup_otps").upsert(
    {
      email,
      user_id: userId,
      otp_hash: otpHash,
      attempts: 0,
      expires_at: expiresIso,
      last_sent_at: nowIso,
    },
    { onConflict: "email" },
  );
  if (upsertError) {
    throw new Error(`Failed saving verification code: ${upsertError.message}`);
  }

  const cfg = await getSmtpConfig(admin);
  await sendOtpEmail(cfg, email, otp);
  return json({ ok: true });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const body = (await req.json()) as {
      action?: string;
      email?: string;
      password?: string;
      otp?: string;
    };

    const admin = getAdminClient();
    const action = body.action ?? "";

    if (action === "health") {
      const cfg = await getSmtpConfig(admin);
      const transporter = createTransporter(cfg);
      await transporter.verify();
      return json({ ok: true, smtp: "verified", from: cfg.fromEmail });
    }

    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "Please enter a valid email address." }, 400);
    }

    if (action === "send") {
      const password = String(body.password ?? "");
      if (password.length < 8) {
        return json({ error: "Password must be at least 8 characters." }, 400);
      }

      const existing = await findAuthUserByEmail(admin, email);
      let userId: string;

      if (existing) {
        if (existing.email_confirmed_at) {
          return json({ error: "An account with this email already exists. Please sign in." }, 409);
        }
        const { error: updateErr } = await admin.auth.admin.updateUserById(existing.id, {
          password,
        });
        if (updateErr) throw updateErr;
        userId = existing.id;
      } else {
        const { data: created, error: createErr } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: false,
        });
        if (createErr || !created.user) {
          throw createErr ?? new Error("Unable to create account.");
        }
        userId = created.user.id;
      }

      return await issueAndSendOtp(admin, email, userId);
    }

    if (action === "resend") {
      const existing = await findAuthUserByEmail(admin, email);
      if (!existing) {
        return json({ error: "No pending account found for this email." }, 404);
      }
      if (existing.email_confirmed_at) {
        return json({ error: "This email is already verified. Please sign in." }, 409);
      }
      return await issueAndSendOtp(admin, email, existing.id);
    }

    if (action === "verify") {
      const otp = String(body.otp ?? "").trim();
      if (!/^\d{6}$/.test(otp)) {
        return json({ error: "Please enter the 6-digit verification code." }, 400);
      }

      const { data: row, error: fetchErr } = await admin
        .from("signup_otps")
        .select("user_id, otp_hash, attempts, expires_at")
        .eq("email", email)
        .maybeSingle();

      if (fetchErr || !row) {
        return json(
          { error: "No active verification code found. Please request a new code." },
          400,
        );
      }

      if (new Date(row.expires_at).getTime() < Date.now()) {
        await admin.from("signup_otps").delete().eq("email", email);
        return json(
          { error: "That verification code has expired. Please request a new code." },
          400,
        );
      }

      if (row.attempts >= MAX_ATTEMPTS) {
        return json(
          { error: "Too many failed attempts. Please request a new verification code." },
          429,
        );
      }

      const candidateHash = await hashOtp(email, otp);
      if (!constantTimeEqual(candidateHash, row.otp_hash)) {
        const nextAttempts = row.attempts + 1;
        await admin.from("signup_otps").update({ attempts: nextAttempts }).eq("email", email);

        const message =
          nextAttempts >= MAX_ATTEMPTS
            ? "Too many failed attempts. Please request a new verification code."
            : "Invalid verification code. Please check your email and try again.";
        return json({ error: message }, 400);
      }

      const { error: confirmErr } = await admin.auth.admin.updateUserById(row.user_id, {
        email_confirm: true,
      });
      if (confirmErr) throw confirmErr;

      await admin.from("signup_otps").delete().eq("email", email);
      return json({ ok: true });
    }

    return json({ error: "Unsupported action." }, 400);
  } catch (error) {
    console.error("[signup-otp]", error);
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    return json({ error: message }, 500);
  }
});
