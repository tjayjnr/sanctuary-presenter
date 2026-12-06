# Sanctuary Presenter

Church presentation software for Windows (Mac later): song lyrics, offline Bibles with verse detection, themes and motion backgrounds, preview/live control, projector and stage-display outputs, countdown timers and media.

## Run it on a Windows PC

1. Install **Node.js 22 LTS** from https://nodejs.org (accept the defaults).
2. Download this repository (green **Code** button → **Download ZIP**) and unzip it, or `git clone` it.
3. Open **Command Prompt** in the folder and run:
   ```
   npm install
   npm start
   ```
4. To make an installer (`release\Sanctuary Presenter Setup.exe`): `npm run dist:win`

For development with hot reload: `npm run dev`. Tests: `npm test`.

## Website version

https://tjayjnr.github.io/sanctuary-presenter/ runs the same app in Chrome or Edge. It is rebuilt on every push to `main`. Data stays in that browser.

## Updates

The desktop app checks for updates on start-up (✦ menu → Check for updates). To publish an update: bump `version` in package.json and push to `main`. The **Build Windows app** workflow publishes a GitHub Release for that version that installed apps download in the background and install on restart.

## Using it

| Action | How |
|---|---|
| Put a slide in preview | Click it |
| Send a slide live | Double-click it, or press **Enter** to send preview live |
| Next / previous slide | **→ / Space** and **←** (moves on to the next service item at the end) |
| Black screen / hide text / clear | **B** / **C** / **Esc** |
| Quick scripture | Type `jn 3:16` in the top bar, Enter = preview, Shift+Enter = live |
| Projector & stage display | **Screens** button → pick a screen for each output → On |

- **Songs:** about 830 public-domain hymns are included. Write lyrics with `[Verse 1]`, `[Chorus]`, `[Bridge]` headings. A blank line starts a new slide. Long sections split automatically. Set the order with `V1 C V2 C B C`. CCLI SongSelect `.txt`, OpenLyrics `.xml` (OpenLP and others) and OpenSong files import directly.
- **Bible:** KJV, NHEB, ASV, Webster, YLT and BBE are built in. Click **+** in the Bible tab to download any of 1,500+ free translations in 1,100+ languages (from the Free Use Bible API); downloads work offline. Browse, word search, or **Detect verses** from typed or pasted sermon text (understands "first Corinthians thirteen verse four", "Romans 8 28", "now look at verse 10").
- **Themes:** 13 built-in themes including motion backgrounds. Duplicate any theme to customise fonts, colours, backgrounds (colour, gradient, motion, picture, video), text boxes, lower thirds and the scripture reference style.
- **Outputs:** any number of audience screens, plus stage displays showing current and next slide, clock, countdown, notes and messages. Audience outputs can be set to a green-screen lower third for livestream keying.
- **Media:** pictures, fliers and videos show full screen; music files play from the operator PC.
- **AI assistant** (**Assistant** button or **Ctrl+K**): uses your own Claude (Anthropic) or ChatGPT (OpenAI) API key. Makes slides, cleans up and splits pasted lyrics (never changes the words), writes sermon outlines that go into the service with stage notes, finds scriptures by topic (verse text always comes from the built-in Bibles), designs event fliers for the screen and social media (optional AI background picture with an OpenAI key), designs slide themes, and answers planning questions. In the desktop app keys are encrypted by Windows and calls are made from the main process; in the web version keys stay in that browser.

Your library is saved in `%APPDATA%\Sanctuary Presenter\library.json` (with a `.bak` backup), and imported media in the `media` folder next to it.

## Project layout

```
electron/        main process (windows, screens, storage, media protocol) and preload bridge
src/control/     operator window: service, songs, Bible, media, themes, slide grid, monitors, timer
src/output/      audience and stage display windows
src/components/  slide renderer (shared by thumbnails, monitors and outputs), icons, modal
src/ai/          AI assistant: provider client, task prompts/schemas, flier renderer, dialogs (keys/calls in electron/ai.cjs)
src/lib/         Bible data + reference parser, song parser, themes, store, live channel
public/bibles/   compact Bible JSON (regenerate with scripts/prepare-bibles.mjs)
```

## Roadmap

See PLAN.md. Next: microphone verse detection, camera inputs, PowerPoint/PDF import, slide & flier designer, weekly planner with reminders, Spotify playback control.

## Data credits

- Cross references (Related verses): OpenBible.info, CC BY, https://www.openbible.info/labs/cross-references/ (built by `scripts/prepare-crossrefs.mjs`).
- Words of Jesus (red letters): marked from public-domain KJV USFM with `\wj` markup (built by `scripts/prepare-redletter.mjs`). Exact in KJV; other versions colour verses that are entirely His words.
