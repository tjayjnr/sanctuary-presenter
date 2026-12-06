# Church presentation app: architecture and phased plan

Working name: **Sanctuary Presenter** (placeholder, easy to rename).

## Stack (recommended)

- **Electron + React + TypeScript + Vite.** A desktop app is required because we need to open full-screen windows on specific projectors/TVs, use cameras and microphones, and work offline during service. Electron runs on Windows and Mac from one codebase and has the most mature multi-display support. (Tauri is lighter, but its webview differs between Windows and Mac, which makes video playback and camera capture less predictable.)
- **Output windows** (audience screen, stage display, extra screens) are separate full-screen windows. The control panel sends them "what is live" over a local channel, so every screen updates instantly with no network.
- **Storage:** local files in the app's data folder (songs, themes, service plans, media). Everything works offline. Cloud sync can be added later.
- **Bibles:** bundled offline, public-domain translations only.

## Honest constraints

1. **Bible versions.** KJV, ASV, YLT, Webster, Bible in Basic English and the New Heart English Bible are public domain and ship with the app. NIV, NKJV, ESV, NLT, AMP and similar are copyrighted. Showing them needs a licence (for example through API.Bible, which offers some of them for church use with a key, or direct publisher permission). We can add an "import licensed version" path later.
2. **Spotify / Apple Music lyrics.** Neither offers lyrics through a public API, so linking them cannot pull lyrics. The legal routes are **CCLI SongSelect** (most churches already hold a CCLI licence, and SongSelect exports lyric files we can import) or a paid lyrics API such as Musixmatch. Spotify can still be linked later for playing music.
3. **Live verse detection.** Needs speech-to-text. Options: a local Whisper model (free, offline, needs a decent PC) or a cloud service (Deepgram / OpenAI, roughly $0.25 to $0.50 per hour of sermon). The hard part, recognising spoken references like "first Corinthians thirteen verse four", is already built in version 1.
4. **Music playback (Spotify / Apple Music).** Spotify: the app remote-controls the Spotify app on the same PC (search, play, pause, skip, now-playing on the stage display). Needs Spotify Premium and a free Spotify developer app; since Feb/Mar 2026 Spotify limits development apps to Premium accounts and 5 users. Apple Music: possible through MusicKit, but needs a paid Apple Developer account ($99/yr) and a DRM-capable Electron build; planned after Spotify. Personal streaming plans are licensed for personal use, so check public-performance licensing. Local audio files (MP3 etc.) play directly in the app.
5. **AI assistant.** Uses Claude or ChatGPT through your own API key. Typical church use costs a few dollars a month.

## Phases

| Phase | What you get |
|---|---|
| **1. Core (done, v0.1)** | Song library and lyrics editor, offline Bibles with reference search and spoken-reference detection from typed or pasted text, themes and motion backgrounds, service order, preview vs live, audience output on any screen, stage display (current, next, clock, timer, messages, item notes), countdown timer, images, videos and music files, keyboard control, livestream lower-third output |
| 2. Live input | Microphone verse detection (Whisper), camera feeds as live sources, PowerPoint/PDF import, **announcement loop** (rotating fliers + countdown before service), **emergency / nursery messages** on screen, **sermon notes on the stage display** (preacher's outline) |
| 3. Design studio | Slide and flier designer with professional templates, text effects, shapes, image tools, export to PNG/PDF for social media, **kids church mode** (playful themes, simple song view) |
| 4. Planning, AI and music | Weekly service planner with calendar and reminders, **team planning** (worship leaders, tech crew, song keys per service), AI assistant (generate slides, fliers, lyrics formatting, sermon notes), CCLI SongSelect import, **CCLI song usage reports**, Spotify playback control, then Apple Music |
| 5. Connected church | **Phone remote control** over church Wi-Fi, **live captions and translation** of the sermon, **livestream overlays sent to OBS / YouTube / Facebook Live** (NDI or browser source), **lighting control** (DMX/Art-Net scenes that follow slides), **cloud backup and sync** to a standby PC, **Google Drive archive**: after each service or program day the app saves a dated folder (e.g. `2026-12-13 Sunday Service`) to your Drive with a PDF of every slide, the order of service, a log of what went live and when (songs, scriptures, media), and the media used. Works offline and uploads when internet is back. Needs a one-time Google sign-in (free Google Cloud app). |
| 5b. Worship band toolkit | Its own window the operator opens on purpose, with a master **on/off switch** (never starts by itself). Drum loop library (ballad, 6/8, Afrobeat, gospel shuffle, praise) with intro/verse/chorus/fill variations, ambient pads in any key, multitrack stems with mute/solo, click track and spoken cues routed to the band's in-ear output only, separate mixer for loop/click/pads, MIDI controller and foot pedal support. Optional "follow lyrics" so the loop switches to the chorus pattern when the chorus slide goes live. **Tempo modes:** *Manual* (type BPM or tap tempo) and *Automatic* (listens to the band through a microphone and gently adjusts loop speed to match, without changing pitch). |
| 6. Polish and release | Signed Windows installer and Mac app, auto-update |

**Worship toolkit notes.** Automatic tempo following is feasible but has limits: it needs a steady pulse to lock on (works well with drums, keys or rhythm guitar; struggles with free-time worship or a cappella), and it reacts over a few beats, so it follows gradual tempo drift rather than sudden jumps. It will show a "locked / listening" indicator and the operator can switch to Manual at any moment. Loops and pads must be our own recordings or royalty-free packs, and click/cues need an audio interface with a separate output for in-ears.

Guesses I made (please correct): one main operator laptop; one projector plus optionally one stage monitor; English first.
