const OWNER_EMAIL = "zaki4588@gmail.com";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function base64Utf8(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function safe(value, max = 5000) {
  return String(value || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}

async function getAccessToken(env) {
  const keys = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"];
  if (keys.some(key => !env[key] || !String(env[key]).trim())) throw new Error("Gmail OAuth configuration is incomplete.");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token"
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) throw new Error("Gmail authorization failed. Check the Production OAuth settings.");
  return data.access_token;
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return new Response("Request origin not allowed.", { status: 403 });
  let form;
  try { form = await request.formData(); }
  catch { return new Response("Invalid form submission.", { status: 400 }); }

  const name = safe(form.get("name"), 120);
  const email = safe(form.get("email"), 254).toLowerCase();
  const subject = safe(form.get("subject"), 180);
  const phone = safe(form.get("phone"), 80);
  const message = safe(form.get("message"), 8000);

  if (!name || !email || !subject || !message) return new Response("Please complete all required fields.", { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return new Response("Please provide a valid email address.", { status: 400 });

  try {
    const accessToken = await getAccessToken(env);
    const body = [
      "New message from the ZakyK website contact form.",
      "",
      "Name: " + name,
      "Email: " + email,
      "Phone: " + (phone || "Not provided"),
      "Subject: " + subject,
      "",
      "Message:",
      message
    ].join("\n");
    const mime = [
      "To: " + OWNER_EMAIL,
      "From: " + OWNER_EMAIL,
      "Reply-To: " + email,
      "Subject: " + subject.replace(/[\r\n]/g, " "),
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      base64Utf8(body)
    ].join("\r\n");
    const sent = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { authorization: "Bearer " + accessToken, "content-type": "application/json" },
      body: JSON.stringify({ raw: base64Utf8(mime).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "") })
    });
    const result = await sent.json().catch(() => ({}));
    if (!sent.ok) {
      console.error("[contact] Gmail API error:", sent.status, result.error?.status || "unknown");
      return new Response("Email service could not send your message. Please try again later.", { status: 502 });
    }
    return new Response("OK", { status: 200, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  } catch (error) {
    console.error("[contact] Delivery failed:", error?.message || "unknown");
    return new Response("Contact form delivery is temporarily unavailable. Please try again later.", { status: 503 });
  }
}
