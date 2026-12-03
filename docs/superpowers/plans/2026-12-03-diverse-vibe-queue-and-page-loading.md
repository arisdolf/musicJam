# Diverse Vibe Queue and Page-Only Skeletons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep similar-track queues varied by artist while preserving song-vibe relevance, and keep shared navigation visible during page loading.

**Architecture:** Enforce the two-track cap inside the existing shared `getSimilarTracks` candidate insertion path. Keep the app shell mounted during account startup and show the existing page skeleton inside the route stage.

**Tech Stack:** React 19, JavaScript, Vite, existing YouTube music service.

**Spec:** `docs/superpowers/specs/2026-12-03-diverse-vibe-queue-and-page-loading-design.md`

## Global Constraints

- At most two similar tracks per Unicode-normalized artist.
- Keep existing similarity queries, relevance order, and taste filtering.
- Keep the app shell mounted during account startup; render skeletons in route content only.
- Do not change manual queue actions, API calls, or skeleton appearance.
- Use Node's built-in test runner; add no test dependency.

## Review Focus

- A third track from one artist is skipped across sources, including case and punctuation variants.
- Non-Latin artist names retain letters and digits when normalized.
- Tracks with empty artist names do not all count as one artist.
- Existing duplicate checks, taste filtering, `limit`, and `ignoreHistory` retain existing behavior.
- Account startup keeps side navigation, top bar, player, and bottom navigation mounted on every route.

---

### Task 1: Diversify similar-track candidates

**Files:**
- Modify: `src/services/youtube.js`

**Interfaces:**
- Consumes: existing `getSimilarTracks(seed, signal, options)` behavior.
- Produces: same signature and return shape, with no more than two tracks per normalized artist.

- [x] **Step 1: Add the artist cap at shared candidate insertion.**

  In the existing `push(track)` helper, normalize the artist with Unicode NFKC, lowercase it, and remove non-letter and non-digit characters. Reject a candidate when its non-empty normalized artist already has two accepted tracks. Increment the count only after the existing ID and title duplicate checks pass. Keep empty artist names uncapped. All search sources and fallback candidates already use this helper.

- [x] **Step 2: Review recommendation behavior in the changed function.**

  Confirm source and fallback results share the cap, while query order, duplicate checks, taste filtering, `limit`, and `ignoreHistory` remain unchanged. Do not add or run tests.

### Task 2: Keep loading skeletons inside route content

**Files:**
- Modify: `src/App.jsx`

**Interfaces:**
- Consumes: existing `loadingAccount`, `PageSkeleton`, and `Suspense` fallback.
- Produces: existing shell components stay mounted while route content shows the current page skeleton.

- [x] **Step 1: Move account-startup skeleton into the route stage.**

  Remove the early return that replaces the whole shell. Inside the existing route-stage `Suspense`, render `PageSkeleton` while `loadingAccount` is true; otherwise render `renderContent()`. Keep the existing lazy-route fallback.

- [x] **Step 2: Review loading boundaries across routes.**

  Confirm the top bar, side navigation, player, and bottom navigation remain outside the loading condition, and page-specific skeletons remain inside route content.

### Task 3: Add artist-diversity tests

**Files:**
- Create: `src/utils/artistDiversity.js`
- Create: `tests/artistDiversity.test.js`
- Modify: `src/services/youtube.js`
- Modify: `package.json`

**Interfaces:**
- Consumes: artist and count map from the existing candidate insertion helper.
- Produces: `takeArtistSlot(track, counts) -> boolean`, used only after duplicate checks.

- [x] **Step 1: Add tests for the artist cap.**

  Cover a third same-artist track across case and punctuation variants, Unicode normalization, and uncapped missing artist names.

- [x] **Step 2: Extract and use the tested helper.**

  Move the current two-per-artist counting into `takeArtistSlot`; preserve the current NFKC, lowercase, and Unicode letter/digit normalization. Call it after ID/title duplicate checks.

- [x] **Step 3: Run the Node test suite.**

  Run `npm test`. Expected: all artist-diversity tests pass.
