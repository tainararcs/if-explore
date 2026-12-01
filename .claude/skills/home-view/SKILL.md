---
name: home-view
description: Implement or change the IF Explore homepage (route `/home`, HomeView.vue) — personalized recommendation shelves built from saved reading preferences, with an AI shelf at the top that the visitor requests with one button (books plus a narrative hook for each). Shelves and AI suggestions come from the project API (`backend/`). Search lives in the catalog (`catalog-view` skill).
---

# Home view

Read `frontend/AGENTS.md`, `frontend/docs/project-guidelines.md`, and
`frontend/docs/design-guidelines.md` first. Foundations (tokens, i18n, models,
catalog service, preferences storage) are described in the `welcome-view` skill;
reuse them, never duplicate them.

## 1. Goal

Simple, intuitive discovery: browse personalized shelves, Play Books/Netflix
style, and ask the AI for a few more picks presented as editorial cards. Every
book card opens the book page (`/books/:id`).

## 2. Access

Route guard: without valid preferences, redirect to `/`. Replace the current
placeholder `HomeView.vue`.

## 3. Layout

```
AppHeader (sticky): [BrandMark] IF Explore   [Para você] [Catálogo completo]   [☰ menu]
Greeting eyebrow + serif h1: "Suas recomendações"
Short line: "Com base em <área 1>, <área 2> e nos títulos que você escolheu."
Area filter chips (horizontal scroll at base): Todas · <selected areas>
AI shelf: "Sugestões da IA"                  (button first; then editorial book cards)
Shelf: "Dos seus gêneros"                    (chosen literary genres, interleaved)
Shelf: "Escolhidos para você"                (course and area)
Shelf: "Parecidos com os que você escolheu"  (similar titles to the chosen books — up to 3 by genre and up to 3 by course/area — interleaved)
        [Ver outras sugestões]               (centered; new shuffle seed, back to the top)
```

- "Catálogo completo" is a header tab to `/catalog` (see the `catalog-view`
  skill), where the search and the filters live.
- Preferences are adjusted from the header menu ("Ajustar preferências",
  `/onboarding?step=areas`, pre-filled) or from the welcome view; the home has
  no link of its own.
- Area filter chips narrow every shelf, the AI shelf included; "Todas" is the default.
- Do not show shelves that end up empty after filtering.

## 4. Shelves

- Section with a serif `h2`. Horizontal list (`<ul>`) with `overflow-x: auto`,
  `scroll-snap-type: x mandatory`, and the scrollbar always hidden.
- Base: free touch scroll, item width ~132px, gap `--space-4`. The scroll region
  bleeds to the viewport edge (padding equals the gutter) so the next card
  peeks, signaling scroll.
- From 900px: paged carousel. Each page fills the visible width with N books
  (at least 2, cards ≥ 150px, gap `--space-5`); previous/next icon buttons move
  one page, and dot pagination below shows and selects the current page
  (`aria-current`, accessible "Página X de Y" labels). A shelf that fits in one
  page is centered and shows no arrows or dots.
- Every home shelf on mobile only (below 900px): one featured book at a
  time, centered (`scroll-snap-align: center`, ~62vw wide), with the previous
  and next books peeking at the edges, plus one dot per book. Neighbors are always
  scaled to ~0.88 with faded covers only (text keeps its contrast), including
  with reduced motion. With motion allowed, the change transitions, and where
  supported a scroll-driven animation (`animation-timeline: view(inline)`)
  makes it follow the finger. Other shelves (related books on the book page)
  keep the free scroll on mobile.
- Each item is a book card linking to the book page: cover (catalog image, or the
  generated one when missing), title, authors (`formatAuthors`), and availability
  badge (label from `copies.status`; "Consulte na biblioteca" while `copies` is `null`).

## 5. AI shelf ("Sugestões da IA")

- Featured panel at the top, before the shelves. Before any request it shows a
  short invitation, the primary button "Pedir sugestões à IA", and a note on
  what is sent (the anonymous profile only).
- The button posts the saved preferences to `POST /api/recommendations/ai`
  (`ai-suggestions-service.ts`) with `excludeIds`: the books already suggested in
  the session and the ones in "Escolhidos para você" (at most 60). The answer is
  exactly 3 books, one from each shelf in the shelf order (`kind`).
  They are shown as `AiSuggestionCard`. On mobile the dark card is vertical:
  category, a 76%-wide 2:3 cover (catalog image shown whole) with the same
  "Explorar" badge as the shelf cards, a smaller serif title, author/year plus the
  availability badge, and a short narrative hook in serif with a small mint
  sparkle. There is no "Ver livro" button on mobile. From 1200px the card is
  horizontal: a 112px cover on the left and the text on the right, with the
  footer aligning the availability badge and the "Ver livro" text link. The AI
  writes the hook from the synopsis in the same recommendation call; when it did
  not provide one, the card uses a short excerpt of the catalog synopsis. The
  generic "you liked X" reason is not shown. The title link covers the whole
  card. Below 1200px the cards scroll horizontally (snap), with one dot per card
  and equal heights; from 1200px the three cards sit in one row.
- Then the button becomes "Outras sugestões". `source: "rules"` (AI down) does
  not add a shelf, because it would repeat the rule-based shelves: show a short
  notice instead. Empty answer and 429 also become short notices.
- The shelf is kept in `sessionStorage` (`ai-suggestions-storage.ts`, ids and
  hooks, keyed by the profile): coming back to the home reloads the books (1
  request) without a new Gemini call. Changing preferences discards it.
- The area filter chips also narrow the AI shelf.

## 6. Data

- `src/features/home/services/recommendation-service.ts` posts the saved
  preferences to `POST /api/recommendations` and validates the shelves it gets
  back. Ranking happens in the API over the whole collection: "Dos seus
  gêneros" takes the books of the chosen genres (ordered by affinity with the
  whole profile), "Escolhidos para você" scores only course (4) and area (2), and
  "Parecidos" uses the affinity with each seed book. Seed books never come back,
  each book appears in one shelf only (the first that shows it), and only shelves
  with at least 3 books are returned (no genres chosen → no genre shelf).
- The request carries a `shuffleSeed` kept in `sessionStorage`
  (`shuffle-seed-storage.ts`): each shelf draws from its best ~40 candidates,
  weighted by score. The same seed gives the same shelves, so coming back from a
  book page keeps them; a new visit or "Ver outras sugestões" draws a new seed.
- Feature composables expose the state: `useHomeRecommendations.ts` (shelves)
  and `useAiSuggestions.ts` (AI shelf).
- States: skeleton shelves while loading, error with retry (`role="alert"`).

## 7. Structure

```
src/features/home/
├── views/HomeView.vue
├── services/recommendation-service.ts
├── models/ai-suggestions.ts
├── services/ai-suggestions-service.ts · ai-suggestions-storage.ts · shuffle-seed-storage.ts
├── composables/useHomeRecommendations.ts · useAiSuggestions.ts
└── components/            (BookShelf and BookCard are shared, in src/components/)
    ├── AiSuggestionShelf.vue
    └── AiSuggestionCard.vue
```

## 8. Done when

- Shelves reflect the saved areas, courses, seed books, and genres.
- Filter and empty/loading/error states work; the AI shelf survives a reload
  without a new Gemini call.
- Shelves are keyboard reachable; no horizontal page scroll at 360px; correct at
  1440px; light and dark themes pass contrast.
- No hardcoded interface text; `npm run lint`, `npm run typecheck`, and
  `npm run build` pass.
