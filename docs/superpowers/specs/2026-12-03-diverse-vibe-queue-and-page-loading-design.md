# Design: Diverse vibe queue and stable page shell

## Intent

When someone plays a search result, keep the automatic queue close to that song's vibe without repeating one artist throughout. Keep navigation and the shared header visible while a page loads.

## Goals and non-goals

- Limit similar recommendations to at most two tracks per normalized artist, across candidate sources and fallback results.
- Keep the current similarity searches, relevance order, and taste filtering.
- Keep the app shell mounted during account startup; show page skeletons only in route content on every page.
- Do not change manual queue actions, recommendation search queries, or skeleton appearance.

## Constraints

`getSimilarTracks` is shared by search playback, queue refill, room suggestions, and For You. The artist limit will apply to those similar-track lists. Existing query behavior and API calls stay in place. `App.jsx` already scopes lazy-route skeletons to page content; only the account-startup branch replaces the whole shell.

## Approaches

1. Keep existing candidates and enforce a two-track artist cap as recommendations are added. This is the smallest change and keeps current vibe relevance. **Approved by the user.**
2. Rebuild candidate searches around richer song metadata, then enforce the cap. This may improve matching, but changes ranking and adds API work.

## Design

Apply one normalized-artist count inside `getSimilarTracks` candidate insertion, so every source and the fallback share the same cap. During account startup, render the existing `PageSkeleton` inside the route stage while the top bar, side navigation, player, and bottom navigation remain mounted. Keep existing per-page lazy-loading fallbacks.

## Open to implementation

No new dependencies, API calls, page layouts, or queue controls. Use existing services and skeleton components.
