const OWNER_EMAIL = "zaki4588@gmail.com";
const MAX_BODY_BYTES = 48000;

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


function winAnsiHex(value) {
  const special = {"€":128,"‚":130,"ƒ":131,"„":132,"…":133,"†":134,"‡":135,"ˆ":136,"‰":137,"Š":138,"‹":139,"Œ":140,"Ž":142,"‘":145,"’":146,"“":147,"”":148,"•":149,"–":150,"—":151,"˜":152,"™":153,"š":154,"›":155,"œ":156,"ž":158,"Ÿ":159};
  let out = "";
  for (const ch of String(value)) {
    const cp = ch.codePointAt(0);
    const byte = cp <= 255 ? cp : special[ch];
    out += (byte === undefined ? 63 : byte).toString(16).padStart(2, "0");
  }
  return out.toUpperCase();
}

function makePdf(sections, brandName) {
  const W = 595.28, H = 841.89, margin = 42, bottom = 48;
  const pages = [];
  let ops = [], y = H - 48;
  const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const text = (x, yy, value, size = 9, font = "F1", color = "202827") => {
    ops.push("BT /" + font + " " + size + " Tf " + color.match(/../g).map(v => parseInt(v,16)/255).join(" ") + " rg 1 0 0 1 " + x.toFixed(2) + " " + yy.toFixed(2) + " Tm <" + winAnsiHex(value) + "> Tj ET");
  };
  const rect = (x, yy, w, h, color) => {
    const c = color.match(/../g).map(v => parseInt(v,16)/255).join(" ");
    ops.push(c + " rg " + x + " " + yy + " " + w + " " + h + " re f");
  };
  const line = (x1, yy, x2, color = "DDE4E2") => {
    const c = color.match(/../g).map(v => parseInt(v,16)/255).join(" ");
    ops.push(c + " RG 0.6 w " + x1 + " " + yy + " m " + x2 + " " + yy + " l S");
  };
  const newPage = () => {
    if (ops.length) pages.push(ops.join("\n"));
    ops = [];
    rect(0, H-8, W, 8, "008870");
    text(margin, H-38, "ZakyK  /  PROJECT INQUIRY", 8, "F2", "008870");
    text(margin, H-58, String(brandName || "Project").slice(0,90), 19, "F2", "17211F");
    text(margin, H-73, "Submitted project details", 8, "F1", "65716E");
    y = H - 98;
    rect(margin, y-20, W-margin*2, 20, "EAF3F1");
    text(margin+9, y-13, "FIELD", 7, "F2", "31534B");
    text(margin+188, y-13, "DETAILS", 7, "F2", "31534B");
    y -= 29;
  };
  const wrap = (value, maxChars) => {
    const words = String(value || "Not provided").replace(/\r/g,"").split(/\s+/);
    const lines = []; let current = "";
    for (const word of words) {
      if (!word) continue;
      if (word.length > maxChars) {
        if (current) { lines.push(current); current = ""; }
        for (let i=0;i<word.length;i+=maxChars) lines.push(word.slice(i,i+maxChars));
      } else if ((current ? current.length+1 : 0)+word.length > maxChars) {
        lines.push(current); current = word;
      } else current += (current ? " " : "") + word;
    }
    if (current || !lines.length) lines.push(current);
    return lines;
  };
  newPage();
  for (const section of sections) {
    if (y < bottom + 34) newPage();
    rect(margin, y-5, W-margin*2, 17, "F1F5F4");
    text(margin+7, y, String(section.title || "DETAILS").toUpperCase(), 7.5, "F2", "008870");
    y -= 22;
    for (const item of (section.fields || [])) {
      const labelLines = wrap(item.label, 25);
      const valueLines = wrap(item.value || "Not provided", 54);
      const rows = Math.max(labelLines.length, valueLines.length);
      for (let i=0;i<rows;i++) {
        if (y < bottom + 16) newPage();
        if (i===0) text(margin+7, y-11, labelLines[0] || "", 8, "F2", "33413D");
        else if (labelLines[i]) text(margin+7, y-11, labelLines[i], 8, "F2", "33413D");
        if (valueLines[i]) text(margin+188, y-11, valueLines[i], 8, "F1", "202827");
        y -= 11;
      }
      y -= 7;
      line(margin, y, W-margin);
    }
    y -= 10;
  }
  if (ops.length) pages.push(ops.join("\n"));
  const objects = [];
  const add = (s) => { objects.push(s); return objects.length; };
  const catalogId = add("");
  const pagesId = add("");
  const font1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const font2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const pageIds = [];
  for (const stream of pages) {
    const streamId = add("<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream");
    const pageId = add("<< /Type /Page /Parent " + pagesId + " 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /Font << /F1 " + font1 + " 0 R /F2 " + font2 + " 0 R >> >> /Contents " + streamId + " 0 R >>");
    pageIds.push(pageId);
  }
  objects[catalogId-1] = "<< /Type /Catalog /Pages " + pagesId + " 0 R >>";
  objects[pagesId-1] = "<< /Type /Pages /Kids [" + pageIds.map(id=>id+" 0 R").join(" ") + "] /Count " + pageIds.length + " >>";
  let pdf = "%PDF-1.4\n%ZakyK\n";
  const offsets = [0];
  objects.forEach((obj,i) => { offsets.push(pdf.length); pdf += (i+1)+" 0 obj\n"+obj+"\nendobj\n"; });
  const xref = pdf.length;
  pdf += "xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";
  for (let i=1;i<offsets.length;i++) pdf += String(offsets[i]).padStart(10,"0")+" 00000 n \n";
  pdf += "trailer\n<< /Size "+(objects.length+1)+" /Root "+catalogId+" 0 R >>\nstartxref\n"+xref+"\n%%EOF";
  return new TextEncoder().encode(pdf);
}

function bytesToBase64(bytes) {
  let binary = "";
  for (let i=0;i<bytes.length;i+=0x8000) binary += String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return btoa(binary);
}

function safeHeader(value) {
  return String(value || "").replace(/[\r\n]/g, " ").trim();
}

async function getAccessToken(env) {
  const required = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"];
  const missing = required.filter((key) => !env[key] || !String(env[key]).trim());
  if (missing.length) {
    console.error("[project-brief] OAuth configuration missing:", missing.join(", "));
    throw new Error("oauth_config_missing");
  }

  let tokenResponse;
  try {
    tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        refresh_token: env.GOOGLE_REFRESH_TOKEN,
        grant_type: "refresh_token"
      })
    });
  } catch (error) {
    console.error("[project-brief] OAuth network request failed:", error?.name || "UnknownError");
    throw new Error("oauth_network_error");
  }

  let tokenData = {};
  try {
    tokenData = await tokenResponse.json();
  } catch {
    console.error("[project-brief] OAuth returned a non-JSON response; HTTP", tokenResponse.status);
    throw new Error("oauth_invalid_response");
  }

  if (!tokenResponse.ok || !tokenData.access_token) {
    const oauthCode = String(tokenData.error || "unknown").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
    console.error("[project-brief] OAuth token refresh rejected; HTTP", tokenResponse.status, "code:", oauthCode);
    throw new Error("oauth_" + (oauthCode || "unknown"));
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
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return json({ error: "Invalid request data." }, 400);
  }

  const clientName = safeHeader(payload.clientName);
  const clientEmail = safeHeader(payload.clientEmail).toLowerCase();
  const brandName = safeHeader(payload.brandName);
  const brief = String(payload.brief || "").trim();
  const report = Array.isArray(payload.report) ? payload.report : [];
  if (report.length > 12 || report.some(s => !s || typeof s.title !== "string" || !Array.isArray(s.fields) || s.fields.length > 30)) {
    return json({ error: "Invalid report structure." }, 400);
  }
  const safeReport = report.map(s => ({
    title: String(s.title).slice(0, 80),
    fields: s.fields.map(f => ({
      label: String(f?.label || "Field").slice(0, 100),
      value: String(f?.value || "").slice(0, 5000)
    }))
  }));

  if (!clientName || !clientEmail || !brandName || !brief) {
    return json({ error: "Please complete all required project inquiry fields." }, 400);
  }
  if (clientName.length > 120 || brandName.length > 160 || clientEmail.length > 254 || brief.length > 12000) {
    return json({ error: "One or more fields exceed the allowed length." }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)) {
    return json({ error: "Please provide a valid email address." }, 400);
  }

  let accessToken;
  try {
    accessToken = await getAccessToken(env);
  } catch (error) {
    const diagnostic = error instanceof Error ? error.message : "oauth_unknown";
    return json({
      error: "Gmail authorization check failed (" + diagnostic + "). No email was sent. Check the Preview OAuth settings."
    }, 503);
  }

  const subject = "New Project Inquiry - " + brandName;
  const pdfSections = safeReport.length ? safeReport : [{ title: "Project Brief", fields: [{ label: "Submitted brief", value: brief }] }];
  const pdfBytes = makePdf(pdfSections, brandName);
  const boundary = "zakyKInquiry_" + crypto.randomUUID().replace(/-/g, "");
  const filename = ("Project-Inquiry-" + brandName).replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 70) + ".pdf";
  const message = [
    "To: " + OWNER_EMAIL,
    "Cc: " + clientEmail,
    "From: " + OWNER_EMAIL,
    "Subject: " + safeHeader(subject),
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="' + boundary + '"',
    "",
    "--" + boundary,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    toBase64(brief),
    "--" + boundary,
    'Content-Type: application/pdf; name="' + filename + '"',
    'Content-Disposition: attachment; filename="' + filename + '"',
    "Content-Transfer-Encoding: base64",
    "",
    bytesToBase64(pdfBytes).match(/.{1,76}/g).join("\r\n"),
    "--" + boundary + "--",
    ""
  ].join("\r\n");

  try {
    const gmailResponse = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { authorization: "Bearer " + accessToken, "content-type": "application/json" },
      body: JSON.stringify({ raw: toBase64Url(message) })
    });
    const gmailData = await gmailResponse.json().catch(() => ({}));
    if (!gmailResponse.ok) {
      const apiStatus = String(gmailData.error?.status || "unknown").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
      const apiCode = Number(gmailData.error?.code || gmailResponse.status);
      console.error("[project-brief] Gmail API rejected send; HTTP", gmailResponse.status, "status:", apiStatus, "code:", apiCode);
      return json({
        error: "Gmail API rejected the message (HTTP " + gmailResponse.status + ", " + apiStatus + "). No successful delivery was confirmed."
      }, 502);
    }
    return json({ ok: true, messageId: gmailData.id || null });
  } catch (error) {
    console.error("[project-brief] Gmail API request failed:", error?.name || "UnknownError");
    return json({ error: "Could not reach Gmail API. No successful delivery was confirmed." }, 502);
  }
}
