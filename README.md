# Sanctuary Presenter

Church presentation software for Windows and Mac (also runs in the browser): song lyrics, offline Bibles with verse detection, themes and motion backgrounds, preview/live control, projector and stage-display outputs, countdown timers and media.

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

The desktop app checks for updates on start-up (✦ menu → Check for updates). To publish an update: bump `version` in package.json and push to `main`. The **Build apps** workflow builds Windows and Mac and publishes a GitHub Release for that version. Windows copies download it in the background and install on restart. Mac copies show **Download version …** (macOS only installs updates in place for apps signed with an Apple developer certificate).

### Mac

Download the `.dmg` for your Mac from the [latest release](https://github.com/tjayjnr/sanctuary-presenter/releases/latest): `arm64` for Apple-chip Macs (M1 and later), `x64` for Intel Macs. Open it and drag the app into Applications. The app isn't signed by Apple yet, so the first time macOS refuses to open it: go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway** (or run `xattr -dr com.apple.quarantine "/Applications/Sanctuary Presenter.app"` in Terminal). Signing and notarising need an Apple Developer account ($99 a year); with one, add the certificate as `CSC_LINK`/`CSC_KEY_PASSWORD` and `APPLE_ID`/`APPLE_APP_SPECIFIC_PASSWORD`/`APPLE_TEAM_ID` secrets, pass them to the Mac build step in `.github/workflows/build-apps.yml`, and remove `identity: "-"` from the build settings.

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
- **AI assistant** (**Assistant** button or **Ctrl+K**): a side panel that works like an AI coding assistant, but for your service. Type what you need ("build next Sunday's service with three hymns about grace and Psalm 23", "make a calm communion theme and use it for all songs", "design a flier for youth night") and it does the work in the app with its tools, showing each step. **Auto** mode makes changes straight away; **Ask first** asks before each change. Going live and deleting always ask. Every request can be undone with one click. Uses your own Claude (Anthropic) or ChatGPT (OpenAI) API key; in the desktop app keys are encrypted by Windows and calls are made from the main process, in the web version keys stay in that browser. Design studios for fliers, themes, lyrics and sermons are one click away in the panel.

- **Plan** (toolbar): team roster with roles and phone numbers, who is serving each week (asked / yes / no), to-do lists with desktop reminders, a weekly "plan the service" nudge, and ready-made reminder messages for WhatsApp, text or email. **Service archive** saves each past service (order, songs, scriptures, sermon notes, team) to any folder, such as your Google Drive folder, or straight to Google Drive.
- **Design**: flier and graphics designer with templates, text, shapes, pictures and the church logo. Sizes for the screen, social posts, stories and print. Download as PNG or add straight to the service.
- **Kids**: bright kids themes, a memory verse game, an easy Bible quiz, fun countdowns, and a simple mode with big buttons for young volunteers.
- **Remote**: control slides from any phone on the church Wi‑Fi (PIN protected).
- **Livestream**: Screens → Livestream overlay gives OBS/vMix a see-through browser source (lyrics lower third or full slides).
- **Live captions**: what the preacher says appears on screen, optionally translated into another language (uses your AI key).
- **Band** (toolbar): a separate window for the worship team with click, pads that follow the song key, and loops (including highlife and afrobeat). Tempo is manual (type or tap) or automatic (listens to the room). Silent until you switch it on. **AI stems**: pick a song file the church owns and split it into vocals, drums, bass and keys/other on the computer (HT-Demucs model, downloaded once, about 170 MB), then play it back as a multitrack with mute, solo, volume, tempo and key change.
- **Lights**: stage lighting over Art-Net or sACN, with scenes and fades that can follow the service (USB DMX works through QLC+).
- **Songs → Usage report**: which songs were shown and how often, for CCLI reporting, as a spreadsheet.

Your library is saved in `%APPDATA%\Sanctuary Presenter\library.json` (with a `.bak` backup), and imported media in the `media` folder next to it.

## Project layout

```
electron/        main process (windows, screens, storage, media protocol) and preload bridge
src/control/     operator window: service, songs, Bible, media, themes, slide grid, monitors, timer
src/output/      audience and stage display windows
src/components/  slide renderer (shared by thumbnails, monitors and outputs), icons, modal
src/ai/          AI assistant: agent loop + app tools (src/ai/agent), provider client, flier renderer, studios (keys/calls in electron/ai.cjs)
src/lib/         Bible data + reference parser, song parser, themes, store, live channel
public/bibles/   compact Bible JSON (regenerate with scripts/prepare-bibles.mjs)
```

## Roadmap

See PLAN.md. Still to come: Apple Music, cloud sync between computers.

## Data credits

- Cross references (Related verses): OpenBible.info, CC BY, https://www.openbible.info/labs/cross-references/ (built by `scripts/prepare-crossrefs.mjs`).
- Words of Jesus (red letters): marked from public-domain KJV USFM with `\wj` markup (built by `scripts/prepare-redletter.mjs`). Exact in KJV; other versions colour verses that are entirely His words.
