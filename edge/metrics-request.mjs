const bodyLimit = 4096;
const quantiles = ["p50", "p95", "p99", "max"];

export function numberIn(value, min, max) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

export function parseTiming(input) {
  if (!input || typeof input !== "object") return null;
  const times = quantiles.map(key => input[key]);
  if (!times.every((value, index) => numberIn(value, index ? times[index - 1] : 0, 120000))) return null;
  return Object.fromEntries(quantiles.map((key, index) => [key, times[index]]));
}

export async function readBody(request) {
  if (!request.body || Number(request.headers.get("Content-Length")) > bodyLimit) return null;
  const buffer = new Uint8Array(bodyLimit);
  const reader = request.body.getReader();
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (length + value.byteLength > bodyLimit) {
      await reader.cancel();
      return null;
    }
    buffer.set(value, length);
    length += value.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, length));
}

export async function receiveMetrics(request, origin, limiter, key, parseReport, record) {
  const headers = { "Cache-Control": "no-store" };
  const respond = status => new Response(null, { status, headers });
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } });
  if (request.headers.get("Origin") !== origin) return respond(403);
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") return respond(415);
  const { success } = await limiter.limit({ key });
  if (!success) return new Response(null, { status: 429, headers: { ...headers, "Retry-After": "60" } });

  let report;
  try {
    const text = await readBody(request);
    if (text === null) return respond(413);
    report = parseReport(JSON.parse(text));
  } catch {
    return respond(400);
  }
  if (!report) return respond(400);
  record(report);
  return respond(204);
}
