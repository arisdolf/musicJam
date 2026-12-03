# Melojam

Melojam helps you discover music, build a queue around a song’s vibe, and listen together with friends in real time.

## Features

- **Music discovery:** Search songs and artists, browse top hits in the Philippines, and get personalized “Just for you” picks from recent listening.
- **Similar-song queues:** Start a queue from any song and keep the music close to its style and mood.
- **Shared listening rooms:** Create a room or join with a shareable code. Playback and the queue stay synchronized for everyone in the room.
- **Queue controls:** Add tracks, play them next, reorder songs, and keep listening after the current queue ends.
- **Personal library:** Save liked songs and create playlists.
- **Friends and invites:** Add friends, send room invites, and rejoin recent rooms.
- **Synced lyrics:** View timestamped lyrics alongside playback when a match is available.
- **Personal settings:** Choose light, dark, or system theme. Install Melojam as a web app on supported devices.
- **API quota view:** Check YouTube discovery usage from Settings.

## Tech stack

- React 19 and Vite
- Firebase Authentication and Realtime Database
- YouTube Data API v3 for music discovery and playback
- LRCLIB for timestamped lyrics

## Run locally

1. Install Node.js 22.12 or newer.
2. Install packages with `npm install`.
3. Copy `.env.example` to `.env.local` and add your Firebase web configuration.
4. Run `npm run dev` and open the local URL Vite prints.

The Vite `/api` proxy currently points to a placeholder deployment URL in `vite.config.js`. Point it at your API deployment, or set `VITE_API_BASE` to an API base URL that serves `/api/youtube`. The deployed API needs `YOUTUBE_API_KEYS` configured server-side.

Useful commands:

```sh
npm run dev
npm run build
npm run lint
```

## Project notes

- Firebase settings are read from `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID`.
- A YouTube Data API v3 key is required for music discovery. Restrict deployed keys to the APIs and origins they need.
- Each listener uses their own YouTube player. Mobile browsers may require a tap before playback.
- Local playback and its queue are saved in browser storage. Room playback and queues are shared through Firebase Realtime Database.
