const OWNER_EMAIL = "zaki4588@gmail.com";
const MAX_BODY_BYTES = 16000;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function toBase64(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function toBase64Url(value) {
  return toBase64(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function safeHeader(value) {
  return String(value || "").replace(/[\r\n]/g, " ").trim();
}

async function getAccessToken(env) {
  const required = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"];
  for (const key of required) {
    if (!env[key]) throw new Error("Server email configuration is incomplete.");
  }
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token"
    })
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error("Google authorization could not be refreshed.");
  }
  return tokenData.access_token;
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("Origin");
  const allowedOrigin = new URL(request.url).origin;
  if (origin && origin !== allowedOrigin) return json({ error: "Request origin not allowed." }, 403);

  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return json({ error: "The submitted brief is too large." }, 413);
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid request body." }, 400);
  }

  const clientName = safeHeader(payload.clientName);
  const clientEmail = safeHeader(payload.clientEmail).toLowerCase();
  const brandName = safeHeader(payload.brandName);
  const brief = String(payload.brief || "").trim();

  if (!clientName || !clientEmail || !brandName || !brief) {
    return json({ error: "Please complete all required project inquiry fields." }, 400);
  }
  if (clientName.length > 120 || brandName.length > 160 || clientEmail.length > 254 || brief.length > 12000) {
    return json({ error: "One or more fields exceed the allowed length." }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)) {
    return json({ error: "Please provide a valid email address." }, 400);
  }

  try {
    const accessToken = await getAccessToken(env);
    const subject = "New Project Inquiry - " + brandName;
    const message = [
      "To: " + OWNER_EMAIL,
      "Cc: " + clientEmail,
      "From: " + OWNER_EMAIL,
      "Subject: " + subject,
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      toBase64(brief)
    ].join("\r\n");

    const gmailResponse = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { authorization: "Bearer " + accessToken, "content-type": "application/json" },
      body: JSON.stringify({ raw: toBase64Url(message) })
    });
    const gmailData = await gmailResponse.json().catch(() => ({}));
    if (!gmailResponse.ok) {
      return json({ error: "Email delivery failed. Please try again later." }, 502);
    }
    return json({ ok: true, messageId: gmailData.id || null });
  } catch {
    return json({ error: "Email service is not configured or authorization is unavailable." }, 503);
  }
}
