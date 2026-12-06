const OWNER_EMAIL = "zaki4588@gmail.com";
const REDIRECT_URI = "https://zakyk.my.id/api/google-oauth/callback";
const COOKIE_NAME = "zk_google_oauth";

function htmlEscape(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function page(title, message, status = 400) {
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>${htmlEscape(title)} | ZakyK OAuth</title>
<style>
:root{color-scheme:dark;font-family:Inter,system-ui,sans-serif;background:#090b0b;color:#f4f7f6}
body{max-width:680px;margin:8vh auto;padding:24px;line-height:1.65}
main{padding:28px;border:1px solid #293331;border-radius:16px;background:#111615}
h1{font-size:24px}p{color:#b8c2bf}code,textarea{font-family:ui-monospace,monospace}
a{color:#83ddc8}textarea{box-sizing:border-box;width:100%;min-height:130px;padding:12px;border:1px solid #45544f;border-radius:9px;background:#080d0b;color:#e9fff8;overflow-wrap:anywhere}
.note{font-size:13px;color:#9baaa5}
</style></head><body><main><h1>${htmlEscape(title)}</h1>${message}</main></body></html>`, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store, max-age=0",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    }
  });
}

function clearCookie() {
  return COOKIE_NAME + "=; Max-Age=0; Path=/api/google-oauth/callback; Secure; HttpOnly; SameSite=Lax";
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const params = url.searchParams;
  const cookieHeader = request.headers.get("Cookie") || "";
  const cookie = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(COOKIE_NAME + "="));
  const cookieValue = cookie ? cookie.slice(COOKIE_NAME.length + 1) : "";
  const [savedState, verifier] = cookieValue.split(".");

  if (params.has("error")) {
    return new Response(page("Google authorization was not completed", "<p>Google returned: " + htmlEscape(params.get("error")) + ". No token was issued.</p>", 400).body, {
      status: 400,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "set-cookie": clearCookie(), "referrer-policy": "no-referrer" }
    });
  }

  const state = params.get("state") || "";
  const code = params.get("code") || "";
  if (!savedState || !verifier || !state || !code || savedState !== state) {
    return new Response(page("OAuth session expired", "<p>The authorization state could not be validated. Start again from the ZakyK OAuth authorization page.</p>", 400).body, {
      status: 400,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "set-cookie": clearCookie(), "referrer-policy": "no-referrer" }
    });
  }
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return new Response(page("OAuth configuration missing", "<p>Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Cloudflare Pages Functions environment variables, then retry.</p>", 503).body, {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "set-cookie": clearCookie(), "referrer-policy": "no-referrer" }
    });
  }

  let tokenResponse;
  try {
    tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: REDIRECT_URI,
        grant_type: "authorization_code",
        code_verifier: verifier
      })
    });
  } catch {
    return new Response(page("Google token exchange failed", "<p>The token endpoint could not be reached. No token was displayed. You can restart the authorization flow.</p>", 502).body, {
      status: 502,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "set-cookie": clearCookie(), "referrer-policy": "no-referrer" }
    });
  }

  const tokenData = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok) {
    const errorCode = String(tokenData.error || "unknown").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 50);
    return new Response(page("Google rejected the authorization", "<p>Google returned <code>" + htmlEscape(errorCode) + "</code>. No refresh token was displayed. Check the OAuth client and registered redirect URI.</p>", 502).body, {
      status: 502,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "set-cookie": clearCookie(), "referrer-policy": "no-referrer" }
    });
  }

  if (!tokenData.refresh_token) {
    return new Response(page("No new refresh token was returned", "<p>Google authorized the request but did not return a refresh token. No existing token has been changed. Check the Google account's existing grant and repeat with explicit consent if needed.</p>", 409).body, {
      status: 409,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "set-cookie": clearCookie(), "referrer-policy": "no-referrer" }
    });
  }

  const token = htmlEscape(tokenData.refresh_token);
  const body = "<p>Google authorization succeeded for <strong>" + OWNER_EMAIL + "</strong>. Copy this refresh token directly into the Cloudflare Production secret named <code>GOOGLE_REFRESH_TOKEN</code>. Never share it or save it in source control.</p>" +
    "<textarea readonly spellcheck=\"false\" aria-label=\"New Google refresh token\">" + token + "</textarea>" +
    "<p class=\"note\">This page does not store the token. It is displayed once in this browser response. After updating the Cloudflare secret, remove this page from browser history and close the tab.</p>";
  return new Response(page("New refresh token created", body, 200).body, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store, max-age=0",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      "set-cookie": clearCookie()
    }
  });
}
