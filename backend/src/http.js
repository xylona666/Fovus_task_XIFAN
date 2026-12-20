export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": process.env.ALLOWED_ORIGIN || "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "OPTIONS,POST",
};

export function json(statusCode, body) {
  return { statusCode, headers: { ...CORS_HEADERS, "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export function parseBody(event) {
  try {
    return typeof event.body === "string" ? JSON.parse(event.body) : event.body || {};
  } catch {
    return null;
  }
}
