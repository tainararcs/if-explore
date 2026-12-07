---
name: taste-onboarding-view
description: Implement or change the IF Explore taste onboarding (route `/onboarding`, TasteOnboardingView.vue) — two walls of covers: three required titles filtered by literary genre, then an optional screen with up to three more filtered by campus course or study area. Saves preferences before going to the home.
---

# Taste onboarding view

Read `frontend/AGENTS.md`, `frontend/docs/project-guidelines.md`, and
`frontend/docs/design-guidelines.md` first. Foundations (tokens, i18n, models,
catalog service, preferences storage) are described in the `welcome-view` skill;
reuse them, never duplicate them.

## 1. Goal

Pick books, not categories: walls of covers, like the Netflix/Pinterest taste
pickers. Literary genres lead and are mandatory; the academic profile (course and
areas) is a second, optional screen, out of the way. A visitor who skips it
finishes in under a minute.

Two independent limits:

- the genre wall requires exactly 3 titles (`seedBookIds`);
- the course/area wall accepts up to 3 more (`studyBookIds`), all optional.

## 2. Screens

The stage lives in the URL (`?step=areas`), so browser back returns to the genre
wall instead of leaving the onboarding. Each stage has one `h1`; on change,
focus it (it has `tabindex="-1"`), which also brings the page to the top.

### Step 1 — genre wall

- Title (serif, h1): "Escolha 3 livros que você leria". Helper: "Filtre por
  gênero para ver mais de cada estilo."
- Filter chips (`CandidateFilters.vue`): "Todos" and each literary genre. One
  active at a time; horizontal scroll on mobile, wrap at `md`+.
  - "Todos" mixes every literary genre. Course and area books are not part of
    this wall: they belong to the optional next step.
  - All come from `getOnboardingCandidates` (`GET /api/recommendations/candidates`
    with `genre` and `limit=12`; no `area` or `course`).
  - Each filter is fetched once and kept; changing areas or courses does not
    change this wall. A new request cancels the previous one.
  - The request sends `exclude` with the ids already shown in this wall. The API
    prefers unseen titles and only repeats them when the group is too small to
    fill the 12. The fallback never completes the wall with course/area titles.
  - Only titles with at least one literary genre are displayed; the frontend also
    filters the candidates by the active genre, as a safety net.
- Entry card for the optional stage, where the old "Curso ou área de estudo" row
  was: a `primary-soft` card with a library icon, eyebrow "Opcional", title
  "Livros do seu curso ou área", helper "Escolha até 3 títulos a mais para as
  recomendações." and an arrow. It opens `?step=areas`.
- Wall of covers (`BookWall.vue`): cover, title, author; at most 12 titles, which
  close every row: 3 columns at base (4 rows), 4 at `sm` (3 rows), 6 at `md`+
  (2 rows). No "show more": the filters are how to see other titles.
  - Picked titles from another filter come first and take the place of the last
    candidates; picked titles already in the filter stay in place. Picked titles
    are never dropped by the wall limit.
  - Choosing a title loads up to 2 similar titles (`GET
    /api/recommendations/candidates/similar`) and shows them next to the chosen
    ones, without replacing the rest of the wall. The similar request excludes
    the chosen titles and everything already visible, and on this wall it sends
    `genre` so only literary titles of the current genre come back. A wall only
    shows similar titles of its own picks, and a title already picked (as
    required or optional) never comes back as a similar.
  - When 3 are picked, the other cards become `aria-disabled` and dimmed.
  - Loading without titles shows cover skeletons; errors have a retry.
  - "Ver outras sugestões" below the wall sends a new `shuffleSeed`: the API
    sorts within a larger window of each group (at least 120 candidates), also
    varies the order of the groups and limits repeated authors. The request
    keeps the last 240 titles shown in `exclude` (~20 batches), so the batches
    do not cycle back after a few clicks. The same seed keeps the same batch,
    and the picked titles stay visible. The wall keeps 12 titles.
- Sticky action bar: three dots and "Faltam N títulos" / "3 títulos escolhidos"
  (`aria-live`), and "Me recomende". The button stays enabled; tapping it before
  3 picks turns the hint red instead of saving.

### Step 2 — course or area wall (optional)

- Back link: "Voltar aos livros por gênero" (goes to `/onboarding`, keeping the
  draft). The header keeps focus mode.
- Title: "Livros do seu curso ou área". Helper: up to 3 titles of the chosen
  course or areas join the recommendations.
- Chips inline (`StudyFilters.vue`) with progressive disclosure: the 8 areas are
  always visible; courses appear only after an area is chosen, grouped by level
  and in alphabetical order, with the degree prefix removed when the short name
  would not collide (`courseDisplayNames`). On mobile each chip row (areas and
  each level group) scrolls horizontally, like the genre filters; from `md` the
  rows wrap, so nothing is hidden on desktop. Selecting a course also selects its
  area; deselecting an area removes its courses. There is no active-filter chip:
  the wall always shows the mix of every selected area and course, so chips
  toggle the profile itself.
- Wall of covers: same grid, up to 12 titles. Titles already picked as required
  are excluded, so the optional picks never duplicate them. The 3 optional picks
  stay first when switching the selection. "Ver outras sugestões" renews the
  seed of this wall only.
  - Candidates come from `GET /api/recommendations/candidates` with `area`,
    `course`, no genre, `limit=15` (3 extra for the excluded required titles) and
    `exclude` with the titles already shown.
  - One list per selection mix, cached; a new mix cancels the previous request.
  - Choosing an optional title also loads up to 2 similar titles and keeps the
    chosen ones visible. This wall has no literary restriction: course and area
    titles are expected here. Only the optional picks bring similar titles to
    this wall; the ones loaded on the genre wall never leak into it.
- Sticky action bar: three dots and "Opcional · N de 3 livros escolhidos", or the
  missing genre titles in red if the visitor arrived early. The only action
  returns to the genre wall, keeping the draft: "Voltar" when nothing was chosen
  (or "Finalizar" after choosing an area, course, or optional book). Saving
  happens on the genre wall, with "Me recomende".

## 3. Layout

Focus mode: `AppHeader` with `focus` (brand and menu, no tabs), and the route
meta `focusMode` hides the floating "back to top" button.

```
AppHeader focus: [BrandMark] IF Explore                    [☰ menu]
[← Voltar]
Title (serif, h1) · helper
[Todos] [Romance] [Aventura] …           ← scrolls sideways on mobile
[Opcional · Livros do seu curso ou área        →]   ← tinted card
Wall of covers                           ← scrolls
───────────────────────────────────────
Sticky action bar: ●○○ Faltam 2 títulos · [Me recomende]
```

```
AppHeader focus: [BrandMark] IF Explore                    [☰ menu]
[← Voltar aos livros por gênero]
Title (serif, h1) · helper
ÁREAS DO CONHECIMENTO
[Ciências Agrárias ✓] [Ciências Humanas] [Tecnologia] …   ← scroll on mobile
CURSOS DAS ÁREAS ESCOLHIDAS
TÉCNICO INTEGRADO AO ENSINO MÉDIO
[Agroindústria] [Agropecuária] [Alimentos] …               ← ≤6, scroll on mobile
GRADUAÇÃO
[Administração] [Sistemas de Informação] …
Wall of covers                            ← required picks excluded
───────────────────────────────────────
Sticky action bar: ●○○ Opcional · 0 de 3 livros · [Voltar | Finalizar]
```

## 4. State and persistence

- `useTasteOnboarding.ts` receives the current stage (`Ref<OnboardingStep>`) from
  the route and owns the draft (`areaIds`, `courseIds`, `seedBookIds`,
  `studyBookIds`), the active genre filter, the stored candidates of both walls,
  the ids already shown per wall, the similar titles per chosen book, a shuffle
  seed per wall, and the final payload.
- Pre-fill from saved preferences (returning visitor, or "Ajustar preferências"
  in the header menu, which opens `/onboarding?step=areas` when preferences
  exist). Saved books (required and optional) are loaded with `getBooksByIds`;
  ids that left the collection are dropped and optional ids never repeat a
  required one.
- Save only on "Me recomende", through `useReadingPreferences()`; abandoning the
  flow must not overwrite existing preferences.
- `genreIds` are not picked directly: `inferGenreIds` derives them from the 3
  required titles only, most frequent first.
- Preferences are complete with exactly 3 required seed books
  (`isCompletePreferences`); genres, areas, courses, and study books are
  optional. `toProfileBody` merges `seedBookIds` and `studyBookIds` for the API.
- Count rules are pure functions in `models/onboarding-draft.ts`
  (`canFinish`, `canChooseStudyBook`, `inferGenreIds`, `toggleValue`).

## 5. Structure

```
src/features/onboarding/
├── views/TasteOnboardingView.vue
├── composables/useTasteOnboarding.ts
├── models/
│   ├── onboarding-draft.ts        (draft, filters, pure rules)
│   └── course-labels.ts           (short course names for the chips)
├── services/
│   ├── onboarding-service.ts         (candidates from the API)
│   └── chip-scroll-hint.ts           (once-per-browser scroll hint)
└── components/
    ├── CandidateFilters.vue         (genre chips)
    ├── ChipScrollRow.vue            (scrollable chip row + first-run hint)
    ├── StudyFilters.vue             (area and course chips)
    ├── BookWall.vue
    └── OnboardingActionBar.vue
```

Shared pieces (`SelectableChip`, `BookCover`, icons) come from `src/components/`.

On mobile, every chip row that overflows (`scrollWidth > clientWidth`) shows a
one-time hint: a thin right chevron that nudges forward twice over a soft fade of
the page background. It is dismissed on the first touch, scroll, or focus, or
after 4 seconds, and never appears again in that browser
(`if-explore:chip-scroll-hint` in `localStorage`). A flag in memory makes sure
only one row claims it per page. With reduced motion the chevron stays still.

## 6. Done when

- Full flow works with keyboard only, including browser back between stages.
- Exactly 3 required books are enforced; the optional stage saves at most 3 more
  and never requires them.
- Preferences saved with the shape in design guidelines §10.3, with genres
  inferred from the required books.
- One candidates request per filter on the genre wall and one per selection mix
  on the course/area wall; switching back does not refetch.
- Works at 360px (sticky bar does not cover the last grid row) and at 1440px, in
  light and dark themes.
- No hardcoded interface text; `npm run lint`, `npm run typecheck`, and
  `npm run build` pass.
