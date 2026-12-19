# Tanmay's portfolio (personal project)

A personal portfolio site with a small chat assistant. It runs on your own computer only and is not deployed anywhere.

## Run it

1. Install Node.js from nodejs.org (once).
2. Open a terminal in this folder and run:

```
npm install
npm start
```

3. Open http://localhost:3000 in your browser.

Stop it with Ctrl + C.

## Chat assistant

- Works right away from a built-in FAQ (edit the `faq` list at the bottom of `index.html`).
- For real AI replies, copy `.env.example` to `.env` and put your API key in it, then restart. `.env` is git-ignored, so the key never reaches GitHub.

## Files

- `index.html` – the portfolio page
- `chatbot.js` – the chat widget
- `server.js` – local server
- `api/chat.js` – the AI reply logic (used when a key is set)
