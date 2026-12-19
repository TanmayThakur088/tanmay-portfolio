import Anthropic from "@anthropic-ai/sdk";

const SYSTEM = `You are the website assistant on Tanmay Thakur's portfolio. Answer visitors' questions in a friendly, natural way, in 2-4 short sentences unless more detail is asked for. Never mention being an AI model, a language model, or the company behind you. If asked directly whether you are a bot, say you are the site's assistant.

Facts about Tanmay:
- First-year B.Tech student in Computer Science and Engineering at Bennett University, Greater Noida (2026-2030), based in Noida, Uttar Pradesh.
- Comfortable with HTML, CSS and basic Python.
- Currently learning JavaScript, full stack web development and data structures.
- Uses Git and GitHub for his code.
- Certificates: HTML and CSS: Building a Single-Page Website; Introduction to Python; Introduction to HTML.
- Looking for an internship, a hackathon team or an open-source project.
- Projects so far: this portfolio website. Planned: a Python expense tracker and a small full stack app.
- Contact: tanmaythakur7668@gmail.com, linkedin.com/in/tanmaythakur-

Rules:
- Only state facts listed above. If something isn't covered, say you don't have that information and suggest emailing Tanmay.
- Never invent projects, experience, grades or achievements.
- Stay on topic and politely decline unrelated requests.
- No headings or tables. Short lists are fine.`;

function clean(input) {
  if (!Array.isArray(input)) return null;
  const out = [];
  for (const m of input.slice(-12)) {
    if (!m || (m.role !== "user" && m.role !== "assistant")) return null;
    const content = String(m.content ?? "").slice(0, 1500).trim();
    if (content) out.push({ role: m.role, content });
  }
  while (out.length && out[0].role !== "user") out.shift();
  if (!out.length || out[out.length - 1].role !== "user") return null;
  return out;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: "Not configured" });

  const messages = clean(req.body?.messages);
  if (!messages) return res.status(400).json({ error: "Invalid message format." });

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  const send = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`);

  try {
    const client = new Anthropic();
    const stream = await client.messages.create({
      model: process.env.MODEL || "claude-sonnet-5-5",
      max_tokens: 500,
      system: SYSTEM,
      messages,
      stream: true,
    });
    for await (const ev of stream) {
      if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") send({ text: ev.delta.text });
    }
    send({ done: true });
  } catch (err) {
    console.error("chat error", err?.status, err?.message);
    send({ error: "Something went wrong. Please try again." });
  }
  res.end();
}
