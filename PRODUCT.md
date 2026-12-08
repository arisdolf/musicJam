# Product

## Platform

Web app built with React and Vite. Installable as a PWA.

## Users

The interface is for the owner and his girlfriend to connect quickly and listen together. A room is still joinable by anyone who has its share code or link.

## Purpose

Melojam provides a shared listening room with synchronized playback and a queue. Accounts keep personal playlists and liked songs available between sessions.

## Main surfaces

- **Connect:** Create a room or join with a 4-to-8-character alphanumeric code or invite link. Room access does not require sign-in.
- **Room:** Search for songs, copy a room code or link, manage the shared queue, and play saved playlists together. The queue advances only through selected tracks and stops when it ends.
- **Playlists:** Sign in with email/password or Google to create, edit, reorder, delete, and play personal playlists and liked songs.
- **Account:** Choose light, dark, or system appearance; edit profile details; change password; sign out; or delete the account.

## Product constraints

- Anyone with a room code can join. There is no two-person cap or verified couple identity.
- Room presence uses the existing count of connected client sessions. It does not identify people.
- Song search and playback use YouTube. Search results are filtered to playable music with matching timestamped lyrics from LRCLIB where available.
- Internal YouTube quota limits remain; the interface shows search errors without a quota page.
- Local playback and its queue remain available outside a room. Room state uses Firebase Realtime Database.
- Removing social and recent-room surfaces does not delete account, playlist, friend, room, or browser-stored records.

## Brand

Product name: **Melojam**. Avoid public-growth messaging, user-count claims, social discovery, and unverified availability promises.

## Design principles

- Get create/join actions onto the first screen.
- Make room links easy to share and the playlist library easy to reach.
- Keep account-backed personal music separate from room access.
- Describe session presence without implying verified identities.
