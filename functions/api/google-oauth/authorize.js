const CLIENT_EMAIL = "zaki4588@gmail.com";
const REDIRECT_URI = "https://zakyk.my.id/api/google-oauth/callback";
const COOKIE_NAME = "zk_google_oauth";

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function response(message, status = 500) {
  return new Response(message, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store, max-age=0",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff"
    }
  });
}

export async function onRequestGet({ env }) {
  if (!env.GOOGLE_CLIENT_ID) {
    return response("OAuth is not configured: GOOGLE_CLIENT_ID is missing.", 503);
  }

  const stateBytes = crypto.getRandomValues(new Uint8Array(32));
  const verifierBytes = crypto.getRandomValues(new Uint8Array(48));
  const state = base64Url(stateBytes);
  const verifier = base64Url(verifierBytes);
  const challengeDigest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const challenge = base64Url(new Uint8Array(challengeDigest));

  const authorizationUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorizationUrl.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/gmail.send",
    access_type: "offline",
    prompt: "consent",
    login_hint: CLIENT_EMAIL,
    include_granted_scopes: "true",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256"
  }).toString();

  return new Response(null, {
    status: 302,
    headers: {
      location: authorizationUrl.toString(),
      "set-cookie": COOKIE_NAME + "=" + state + "." + verifier + "; Max-Age=600; Path=/api/google-oauth/callback; Secure; HttpOnly; SameSite=Lax",
      "cache-control": "no-store, max-age=0",
      "referrer-policy": "no-referrer"
    }
  });
}
