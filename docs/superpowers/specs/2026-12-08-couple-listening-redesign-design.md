# Melojam: couple-first listening redesign

**Status:** Approved for implementation
**Date:** 2026-12-08

## Intent

Make it quick for the user and their girlfriend to open the same room, find music, and listen with synchronized playback. Keep accounts because they are needed for personal playlists.

## Goals

- Keep guest room creation and joining with a shareable code or link. A room does not require sign-in.
- Keep Firebase email/password and Google sign-in, saved playlists and liked songs, playlist editing, and playlist playback in a room.
- Keep song search, synchronized playback, the shared queue, and the persistent player.
- Reduce the main navigation to **Connect**, **Playlists**, and **Account**. The active room is a focused listening surface rather than another discovery page.
- Use the selected **Signal Room** direction: a cobalt navigation rail, a warm pale listening surface, coral and lime state colors, and a paired signal mark that reflects listener presence. The signal represents room presence; it does not represent captured audio.

## Remove from the product UI

- Friends, friend requests, friend-only room invites, usernames, and friend invitation notifications.
- Trending and personalized home feeds, similar-song recommendations, and the recent-rooms page.
- The API quota page and its Settings entry. Keep internal quota limits and clear search error handling so YouTube failures remain understandable.
- The Liquid Glass theme. Retain light, dark, and system appearance choices in Account.

## Main screens

- **Connect:** Create a room or join with a code/link. Keep the user's playlist library one step away. No public charts or recommendations.
- **Room:** Show connection state and a copyable room link, then song search, the shared queue, playlist actions, and the synchronized player. Anyone with the room code can join; the room is not capped at two listeners.
- **Playlists:** Preserve personal playlist creation, editing, ordering, deletion, liked songs, and playback. Keep existing playlist records.
- **Account:** Keep appearance, profile, password, sign-out, and account deletion controls. Remove friend and quota settings.

## Constraints and data safety

- Keep the current React/Vite, Firebase Authentication, and Firebase Realtime Database architecture and existing playlist and room data shapes.
- Do not migrate or delete account, playlist, friend, room, or browser-stored records as part of this UI change. Removing the friend and recent-room surfaces leaves any old records untouched.
- Keep `?room=` invite links working. Existing local and room playback behavior stays available through the current player.
- Do not add room access controls or a two-person membership limit. The existing share code remains the access mechanism.
- Song search starts inside an active room. A signed-out visitor can create or join a room before searching; an account holder can still play saved playlists locally.
- Remove similar-song auto-adds when a track starts and automatic queue refills at queue end. Queue additions stay user-directed through search or playlists.
- The paired signal follows the existing room-session count. Its labels describe listener presence, not a verified identity; a shared code can still admit more than two sessions.

## Non-goals and anti-goals

- No account requirement for joining rooms, friend graph, public discovery, or verified couple identity.
- No automatic song recommendations or queue changes. Do not turn Connect into a general music-discovery homepage.
- No Firebase schema, data-migration, or server access-control changes.

## Approaches considered

1. **Trim and redesign the existing app — selected implementation path.** Preserve the working account, playlist, room, and player flows; remove the separate social and discovery surfaces; redesign the remaining screens together. This uses the behavior and data the app already has.
2. **Rebuild the app around a new pair-only service.** This adds account pairing and server-side room restrictions, which the user declined in favor of share codes and which the repository does not currently define.
3. **Keep every feature but hide the extra pages.** This leaves the broader product behavior in place and does not meet the request to remove unnecessary features.

## Open to the builder

Use existing components and styles where they preserve the selected direction and working behavior. Remove obsolete callers, page components, and styles with the features they support. Keep error, loading, empty, responsive, and keyboard states. Do not add new dependencies or change Firebase schemas.

## Completion

The Connect, Room, Playlists, and Account flows remain usable; old share links still open rooms; saved account data remains intact; the removed social and discovery surfaces are no longer reachable through navigation or direct in-app routes; and the redesigned pages are inspected at desktop and phone widths.
