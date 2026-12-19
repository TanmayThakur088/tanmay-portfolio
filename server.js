// Local development server: serves the portfolio and the chat API on your own computer only.
import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import chat from "./api/chat.js";

const dir = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "50kb" }));
app.post("/api/chat", chat);
app.get("/", (_req, res) => res.sendFile(path.join(dir, "index.html")));
app.get("/chatbot.js", (_req, res) => res.sendFile(path.join(dir, "chatbot.js")));

// Listen on this computer only, so nobody else on your network can use your key.
app.listen(PORT, "127.0.0.1", () => {
  console.log(`Portfolio running at http://localhost:${PORT}`);
  if (!process.env.ANTHROPIC_API_KEY) console.log("No API key found, so the chatbot will answer from its built-in FAQ.");
});
