# Gapnote

The note that finds its own missing answers. Claude does the thinking. This app stores the note, gives each person a link with only their own questions, and fills in their answers. There is no AI and no AI key inside it.

## Put it live (free Cloudflare account)

1. Install Node.js 22 or newer from https://nodejs.org
2. Make a free account at https://dash.cloudflare.com
3. Unzip this folder. Open a terminal inside it (on Windows: click the folder's address bar, type `cmd`, press Enter).
4. Run these one at a time:

       npm install
       npx wrangler login
       npm run deploy

   `login` opens your browser: press Allow. If `deploy` asks you to pick a workers.dev name, choose any name you like.
5. The last command prints your live link, like `https://gapnote.YOUR-NAME.workers.dev`. The database is created by itself.

## Connect Claude

1. Open your live link and create an account.
2. Press **Connect Claude** and copy the connection link.
3. In Claude: Customize > Connectors > Add > Add custom connector. Name it Gapnote and paste the link.
4. In a new chat, send the example shown on that page.

## What to send Volopay

- **Live app:** your link, with the username and password of a separate test account (not a password you use anywhere else).
- **MCP link:** the connection link from that same test account, so what they type in Claude shows up when they log in.
- **Steps:** "In Claude, open Customize > Connectors > Add > Add custom connector, name it Gapnote and paste the link. Then ask Claude to save some messy notes to Gapnote."

## Run it on your own computer

`npm run dev`, then open http://localhost:8888. In a second terminal, `npm test` checks the whole flow. Claude on the web cannot reach this local copy, so use the live one with Claude.

## What is where

- `src/mcp.js`: the four actions Claude can use
- `src/store.js`: accounts, notes, questions and answers (SQLite)
- `src/api.js`: what the app's screens call
- `public/`: the planner's screens and the answer page

## Not in this version

Automatic reminders, password reset, and payments.
