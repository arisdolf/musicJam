# Melojam

Melojam gives you and your girlfriend one room for synced playback, a shared queue, and saved playlists.

## Features

- Create a room or join with a room code or invite link. Room links do not require an account.
- Search for songs inside a room. Anyone with the room code can join.
- Keep playback and the queue in sync. Queue changes come from songs you choose; the queue stops when it ends.
- Sign in with email/password or Google to save liked songs and playlists.
- Play a saved playlist locally or in a room. Update, reorder, or delete playlists from your library.
- View synced lyrics when a match is available. Choose light, dark, or system appearance.

## Tech stack

- React 19 and Vite
- Firebase Authentication and Realtime Database
- YouTube Data API v3 for song search and playback
- LRCLIB for timestamped lyrics

## Run locally

1. Install Node.js 22.12 or newer.
2. Install packages with `npm install`.
3. Copy `.env.example` to `.env.local` and add your Firebase web configuration.
4. Run `npm run dev` and open the local URL Vite prints.

The Vite `/api` proxy points to the configured YouTube API deployment. Set `VITE_API_BASE` to an API base URL that serves `/api/youtube`, or update the proxy in `vite.config.js`. The API needs `YOUTUBE_API_KEYS` configured server-side.

## Project notes

- Firebase settings use `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID`.
- Restrict deployed YouTube keys to the APIs and origins they need.
- Each connected session uses its own YouTube player. Mobile browsers may require a tap before playback.
- Local playback state is stored in browser storage. Shared room playback and queues use Firebase Realtime Database.
- Saved playlists and liked songs are tied to a signed-in account. Existing records remain in Firebase when social pages are removed.

Useful commands:

```sh
npm run dev
npm run build
npm run lint
```
