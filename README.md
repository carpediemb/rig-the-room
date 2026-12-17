# Rig the Room

**Rig the Room** is a real-time, browser-based social-manipulation party game for **4–20+ players** (optimized for 8–20+ with Small-Group Mode for 4–7). One shared **Host Screen** (`/host`) runs the TV display, timers, QR code, animated dot plots, and Web Audio cues, while every player joins from their smartphone browser (`/play`) with zero downloads or accounts.

## Architecture

- **Frontend (`/`, `/host`, `/play`)**: React 19 + TypeScript + Vite + Vanilla CSS high-contrast dark studio design system.
- **Authoritative Real-Time Backend**: Cloudflare Workers + SQLite-backed Durable Objects (`GameRoomDO`) managing WebSockets, server alarms, weighted role rotation, strict cover-guess isolation, reconnect session recovery, and late-join spectator queues.
- **Pure Game Engine (`shared/engine.ts`)**: Fully unit-tested scaling rules, slider & 4-choice mission calibration, scoring formula, 6-beat story reveal, and end-of-game awards.

## Features Implemented

- **5-Round Arc**: Classic Sliders (R1/R2), Underdog Hijack 4-Choice with unanimous/tie backup swap (R3), The Wiretap with Lobby toggle (R4), and 2× Points Callback Finale referencing an earlier escaped Rigger with R1 vs. R5 mean comparison (R5).
- **Onboarding for New Players**: Host-controlled 6-slide TV "How to Play" briefing in the Lobby + always-available Rules Guide modal on Landing, TV, and Phones.
- **Privacy & Anti-Cheat**: Identical neutral Role Peek screen across Crowd & Rigger (hold-to-peek and tap-to-toggle), zero-leak server state projection, and strict Rigger cover-input isolation.
- **37 Curated Prompts + Custom Prompt Editor**: No-repeat prompt rotation across rematches plus Lobby custom Slider & 4-Choice prompts.
- **Resilience & Host Controls**: Reconnect token recovery via `localStorage`, mid-game QR late-join queue, Pause/Resume, Skip/Next, Kick AFK players, Audio Mute, Reduced Motion toggle, and one-click Rematch.

## Local Development & Verification

```bash
npm install
npm test             # Runs all Vitest verification checklist tests
npm run typecheck    # Typechecks frontend, shared engine, and Cloudflare Worker
npm run build        # Builds static SPA bundle into dist/
npm run dev:worker   # Runs Cloudflare Worker + Durable Objects locally on :8787
npm run deploy       # Builds and deploys live to Cloudflare Workers
```
