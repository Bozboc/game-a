# Play Console MCP

Lets Claude manage the Mall Mogul Play Console from chat. It drives the real Console in a Chrome window you signed
in to yourself (attached over the Chrome debugging port), because Google's Play Developer API has **no** endpoint for
tester email lists. No passwords or tokens are stored anywhere.

## One-time setup

1. `npm install` in this folder (done once).
2. `powershell -File tools/play-mcp/start-chrome.ps1` — opens a separate Chrome profile
   (`%USERPROFILE%\.mallmogul\play-chrome-profile`) with debugging on port 9222. **Sign in to the Google account that
   owns the Play Console in that window.** It stays signed in afterwards.
3. Restart Claude Code in `D:\game_a` and approve the `play-console` server from `.mcp.json`.

Keep that Chrome window open while you use the tools. Settings can be changed with env vars: `PLAY_CDP`,
`PLAY_DEVELOPER_ID`, `PLAY_APP_ID`, `PLAY_TESTER_LIST`.

## Tools

| Tool | What it does |
|---|---|
| `play_status` | Chrome reachable and signed in? |
| `play_list_testers` | Addresses on the Internal testing list, and every list with its size |
| `play_add_testers` | Adds addresses (skips ones already there), saves, then re-reads to verify |
| `play_remove_testers` | Removes addresses and saves (a list can't be left empty) |
| `play_join_link` | The opt-in link testers open to install the build |

## How the Console pages work (what each tool automates)

- Internal testing → Testers: `…/app/<appId>/tracks/internal-testing?tab=testers` (the direct URL works).
- Lists are grid rows (`role=row`: name, user count). The button `Edit email list <name>` opens the editor dialog.
- In the editor: field labelled `Add email addresses` (comma-separated, Enter adds), one `Remove email address <email>`
  button per address, then `Save changes` and a confirming `Save`.
- Email lists are shared by the whole developer account, not only this app.
- The join link is the `aria-label` of the `Copy link: …` button (clipboard reads hang).

## Adding more tools

Add a function in `console.mjs` (use `withPage`) and register it in `server.mjs`. Good next ones: upload an `.aab` to
a track, edit release notes, roll out / halt a release, read review status.
