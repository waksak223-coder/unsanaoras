const securityHeaders = {
  "Cache-Control": "no-store, private",
  "Content-Security-Policy": "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  "Content-Type": "application/json; charset=utf-8",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-Robots-Tag": "noindex, nofollow, noarchive"
};

function respond(body, status) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: securityHeaders
  });
}

function isValidAttempt(value) {
  return value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === 2 &&
    typeof value.alarmTime === "string" &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.alarmTime) &&
    Number.isInteger(value.timerSeconds) &&
    value.timerSeconds > 0 &&
    value.timerSeconds <= 5999;
}

async function verifyUnlock(request, env) {
  if (request.method !== "POST") {
    return respond({ error: "Method not allowed." }, 405);
  }

  const requestUrl = new URL(request.url);
  if (request.headers.get("Origin") !== requestUrl.origin ||
      (request.headers.get("Sec-Fetch-Site") &&
       request.headers.get("Sec-Fetch-Site") !== "same-origin")) {
    return respond({ error: "Forbidden." }, 403);
  }

  const contentType = request.headers.get("Content-Type") || "";
  if (contentType.split(";")[0].trim().toLowerCase() !== "application/json") {
    return respond({ error: "Unsupported content type." }, 415);
  }

  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > 1024) {
    return respond({ error: "Request too large." }, 413);
  }

  const rawBody = await request.text();
  if (rawBody.length > 1024) {
    return respond({ error: "Request too large." }, 413);
  }

  let attempt;
  try {
    attempt = JSON.parse(rawBody);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return respond({ error: "Invalid request." }, 400);
  }
  if (!isValidAttempt(attempt)) {
    return respond({ error: "Invalid request." }, 400);
  }

  if (!env.UNLOCK_SEQUENCE) {
    return respond({ error: "Service unavailable." }, 503);
  }

  let sequence;
  try {
    sequence = JSON.parse(env.UNLOCK_SEQUENCE);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return respond({ error: "Service unavailable." }, 503);
  }
  if (!isValidAttempt(sequence)) {
    return respond({ error: "Service unavailable." }, 503);
  }

  return respond({
    unlocked: attempt.alarmTime === sequence.alarmTime &&
      attempt.timerSeconds === sequence.timerSeconds
  }, 200);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/verify") {
      return verifyUnlock(request, env);
    }
    return env.ASSETS.fetch(request);
  }
};
