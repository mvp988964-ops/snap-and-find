# SNAP & FIND — starter project

This ZIP contains a completed starter version based on the CSS and server code shared in the chat. The HTML you sent was cut off and no `script.js` was included, so those two files have been completed to make the upload/camera/analyze flow work together.

## Included files
- `index.html` — page structure
- `style.css` — responsive dark theme
- `script.js` — image upload, camera capture, JPEG conversion, and API request
- `server.js` — Node.js server and OpenAI vision endpoint
- `package.json` — project setup

## Requirements
- Node.js 20 or newer
- An OpenAI API key with API access and billing configured

## Run locally
1. Extract the ZIP.
2. Open a terminal in the extracted `snap-and-find` folder.
3. Set your API key as an environment variable. Do not paste it into `script.js` or `index.html`.

   macOS/Linux:
   `export OPENAI_API_KEY="your_key_here"`

   Windows PowerShell:
   `$env:OPENAI_API_KEY="your_key_here"`

4. Run:
   `npm start`

5. Open `http://localhost:3000` in your browser.

## Important notes
- The API key is read only by `server.js`; never publish it or share it in chat.
- Camera access generally requires localhost or HTTPS.
- This version identifies objects. It does not yet search Amazon or other stores, verify live listings, or calculate market prices.
- The server binds to `127.0.0.1` for local testing. Before public deployment, add proper authentication, rate limiting, request quotas, logging, and production hosting configuration.
- API usage may incur charges. Check your provider's current pricing and limits.
