import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const PORT = Number(process.env.PORT || 3000);
const HOST = "0.0.0.0";
const MAX_BODY = 6 * 1024 * 1024;
const MODEL = process.env.VISION_MODEL || "gpt-4.1-mini";
const API_KEY = process.env.OPENAI_API_KEY;

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8"
};

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  });
  res.end(type.startsWith("application/json") ? JSON.stringify(body) : body);
}

async function readJson(req) {
  let size = 0;
  const chunks = [];

  for await (const chunk of req) {
    size += chunk.length;

    if (size > MAX_BODY) {
      const error = new Error("Request is too large. Choose a smaller image.");
      error.status = 413;
      throw error;
    }

    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Invalid JSON request.");
    error.status = 400;
    throw error;
  }
}

async function analyzeImage(dataUrl) {
  if (!API_KEY) {
    const error = new Error(
      "Vision is not configured. Set OPENAI_API_KEY on the server."
    );
    error.status = 503;
    throw error;
  }

  if (typeof dataUrl !== "string") {
    throw new Error("Missing image.");
  }

  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);

  if (!match) {
    throw new Error("Invalid image. Please upload a supported image.");
  }

  const bytes = Buffer.from(match[1], "base64");

  if (
    bytes.length < 4 ||
    bytes[0] !== 0xff ||
    bytes[1] !== 0xd8 ||
    bytes[2] !== 0xff
  ) {
    throw new Error("Invalid JPEG image.");
  }

  const prompt = `
Identify the main physical object in this image.

Return ONLY valid JSON with these keys:
object_name, category, brand, model, colors, material, condition,
characteristics, alternatives, confidence, uncertainty, search_query.

Rules:
- Use null for unknown values.
- colors, characteristics and alternatives must be arrays of strings.
- confidence must be a number from 0 to 1 representing your own assessment,
  not a statistically calibrated probability.
- Never invent a brand, model, price, listing, or seller.
- Describe condition and material only when visually supported.
- If identification is unreliable, explain what additional image or information
  would help in uncertainty.
- search_query should contain a concise useful shopping search phrase, or null.
`;

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: MODEL,
      store: false,
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: prompt },
          { type: "input_image", image_url: dataUrl }
        ]
      }]
    }),
    signal: AbortSignal.timeout(45000)
  });

  if (!response.ok) {
    let detail = "";

    try {
      const errorPayload = await response.json();
      detail = errorPayload?.error?.message || "";
    } catch {}

    const error = new Error(
      detail
        ? `Vision service error: ${detail}`
        : `Vision service failed (${response.status}). Check API access and billing.`
    );

    error.status = 502;
    throw error;
  }

  const payload = await response.json();

  const outputText = (payload.output || [])
    .flatMap(item => item.content || [])
    .filter(part => part.type === "output_text")
    .map(part => part.text)
    .join("");

  try {
    const cleaned = outputText.trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");

    const result = JSON.parse(cleaned);

    if (!result || typeof result !== "object" || Array.isArray(result)) {
      throw new Error();
    }

    return result;
  } catch {
    throw new Error("Vision service returned an unreadable result. Please retry.");
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

    if (req.method === "GET" && url.pathname === "/") {
      const html = await readFile(
        new URL("./index.html", import.meta.url),
        "utf8"
      );
      return send(res, 200, html, "text/html; charset=utf-8");
    }

    if (
      req.method === "GET" &&
      ["/style.css", "/script.js"].includes(url.pathname)
    ) {
      const filename = url.pathname.slice(1);
      const content = await readFile(
        new URL(`./${filename}`, import.meta.url),
        "utf8"
      );
      return send(res, 200, content, mimeTypes[extname(filename)]);
    }

    if (req.method === "POST" && url.pathname === "/api/analyze") {
      const origin = req.headers.origin;

      if (origin) {
        let originHost;

        try {
          originHost = new URL(origin).host;
        } catch {
          return send(res, 403, { error: "Invalid origin." });
        }

        if (originHost !== req.headers.host) {
          return send(res, 403, { error: "Origin not allowed." });
        }
      }

      const body = await readJson(req);
      const result = await analyzeImage(body.image);

      return send(res, 200, { result });
    }

    return send(res, 404, { error: "Not found." });

  } catch (error) {
    const status = error.status || (error.name === "TimeoutError" ? 504 : 400);

    const message = error.name === "TimeoutError"
      ? "Vision request timed out. Please retry."
      : error.message || "Unexpected error.";

    return send(res, status, { error: message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`SNAP & FIND running at http://${HOST}:${PORT}`);
});
