# Couple Listening Redesign Implementation Plan

> **For agentic workers:** Follow `superpowers:executing-plans`; complete each task in this session.

**Goal:** Reduce Melojam to connecting, shared listening, saved playlists, and account controls for the user and their girlfriend.

**Architecture:** Keep the current React/Vite app, Firebase Auth, Realtime Database, room links, playback, and playlist data. Remove unused social and discovery surfaces, then restyle the retained shell and pages around the approved Signal Room direction.

**Tech Stack:** React, Vite, Firebase, existing CSS tokens, Lucide.

**Spec:** `docs/superpowers/specs/2026-12-08-couple-listening-redesign-design.md`

## Global Constraints

- Accounts remain available for saved playlists; room creation and joining remain guest-accessible.
- Keep existing playlist and room data shapes; do not change Firebase schemas or access rules.
- Keep `?room=` invite links and the existing room-code join flow.
- Anyone with a room code can join; do not add a two-person cap.
- Keep search inside an active room; remove automatic recommendations and queue refills.
- Do not add dependencies or migrate/delete user data.
- Do not add or run tests unless requested; inspect the rendered UI at phone and desktop widths.

## Review Focus

- Old `?room=` links and pasted full links must still join the right room.
- Signed-out users must create/join rooms; playlist actions must still ask them to sign in.
- Saved playlists, liked songs, and existing Firebase records must remain intact.
- Narrow screens and keyboard navigation must retain usable controls and visible focus.
- Room presence text must describe sessions, not verified people.

## Files and Responsibilities

- `src/App.jsx`, `src/utils/appHistory.js`, `src/components/Sidenav.jsx`, `BottomNav.jsx`: route shell and navigation.
- `JoinRoom.jsx`, `MusicRoom.jsx`, `PersistentPlayer.jsx`, `Topbar.jsx`: Connect, room, share, search, and playback interactions.
- `Settings.jsx`, `Playlists.jsx`, `Skeleton.jsx`, `useRoom.js`, `youtube.js`: retained account/library flow and obsolete feature callers.
- `src/styles/tokens.css`, `index.css`, `layout/*`, `pages/*`, `components/*`, `SignalRoom.css`: visual system and retained surfaces.
- `README.md`, `PRODUCT.md`, `DESIGN.md`: product and design documentation.
- Remove route-only friend, recent-room, quota pages and their UI; preserve stored data.

## Tasks

### Task 1: Trim product routes and remove automatic discovery

- [x] Keep home/connect, room, playlists, and account routes. Retain `recent` as a legacy route value but resolve it to Connect.
- [x] Remove friends provider, friend invite UI, recent-room and quota routes, notifications, HomeSearch, feed, and recommendation callers.
- [x] Keep authentication, playlist CRUD, liked songs, account deletion, and existing Firebase data.
- [x] Remove persistent-player song search so song search starts inside a room; keep its queue/player controls.
- [x] Remove `liquid-glass` from selectable themes. Preserve light, dark, and system.
- [x] Update product documentation and scan for stale imports and user-facing feature references.

### Task 2: Build the Connect and shared Room surfaces

- [x] Redesign Connect around create room and join-by-code/link; show a clear playlist link and guest account actions.
- [x] Keep room code/link sharing; replace friend invite modal with one-click copy-link and copy-code actions.
- [x] Retain room search, user-directed queue, saved-playlist actions, synchronized playback, and member-session status.
- [x] Remove similar-song UI, automatic additions, and queue-end refills.
- [x] Check session-presence language and preserve queue transfer when leaving.

### Task 3: Redesign playlists and account; finish visual QA

- [x] Preserve playlist creation, editing, reordering, deletion, liked songs, and playback. Remove CSV import as a non-core feature.
- [x] Reduce Account to appearance, profile, password, sign-out, and account deletion.
- [x] Apply Signal Room cobalt rail, warm listening canvas, coral/lime state colors, typography, responsive layout, focus and loading/error/empty states.
- [x] Remove unused page styles and update `README.md`, `PRODUCT.md`, and `DESIGN.md`.
- [x] Inspect desktop and 320/390/480px screenshots plus the Room at phone/desktop widths; fix visible overflow and contrast issues.

## Completion

Connect, Room, Playlists, and Account remain usable; account-backed playlists and old room links still work; removed pages have no route or nav entry; and the retained app uses the approved Signal Room direction. No automated tests are run under the active workspace instruction.
