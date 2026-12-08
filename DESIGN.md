# Melojam design system

## Direction

**Signal Room**: a focused listening space for a couple. Use a warm canvas, cobalt navigation rail, coral status detail, and lime playback signal. The UI leads with connecting, shared playback, playlists, and account controls.

## Tokens

| Token | Light | Dark |
| --- | --- | --- |
| Canvas | `#F4F0E5` | `#131729` |
| Surface | `#ECEBF4` | `#1B2036` |
| Card | `#FBFAF5` | `#202741` |
| Cobalt | `#25337C` | `#1B255A` |
| Coral | `#A44736` | `#F08B70` |
| Lime signal | `#DDEE6A` | `#DDEE6A` |
| Main text | `#202544` | `#F6F4EB` |
| Secondary text | `#596079` | `#C0C5DC` |

Spacing uses a 4px base. Main cards use 18px radii; controls use 10–12px radii. Body and display text use the Manrope stack, with system fallbacks. Keep body copy readable at 65–75 characters per line.

## Components

- Desktop uses a 236px cobalt rail and a warm main canvas. Phones use a three-item Connect, Playlists, Account bottom navigation.
- Connect has one create/join panel and one simple playlist access row.
- Room actions expose invite-link and code copy, room search, saved playlist actions, and the shared queue.
- The persistent player uses a dark cobalt surface and lime play control.
- Account sections use simple dividers. Appearance offers Light, Dark, and System.
- Inputs, disabled states, errors, empty states, and keyboard focus use semantic color tokens.

## Motion and accessibility

Use one restrained route entrance. Respect `prefers-reduced-motion`. Maintain visible focus and 44px minimum touch targets where possible. Primary controls retain at least 4.5:1 text contrast.

## Product limits

No public charts, social graph, recommendations, or quota dashboard. Accounts save playlists; room codes remain shareable and are not identity checks.
