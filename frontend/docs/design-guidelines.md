# Design Guidelines

Visual identity, layout, and interaction rules shared by every view of
**IF Explore**. `docs/project-guidelines.md` governs code organization; this file
governs how the interface looks and behaves. View-specific decisions live in the
skills under `.claude/skills/` at the repository root.

## 1. Product and principles

IF Explore modernizes the discovery of books from the Biblioteca Roberval Cardoso
(IF Sudeste MG – Campus Barbacena) and recommends readings from a short taste
onboarding. It does **not** reimplement the library system: loans, reservations,
and full records stay on the official site. Catalog data comes from the project
API (`backend/`), which keeps a daily copy of the library catalog; the frontend
never calls the library catalog directly.

There is no authentication. Preferences are stored only in the visitor's browser.

Principles:

1. **Classic interface, modern experience.** Paper, serif typography, and
   institutional greens; fluid, fast, touch-friendly interactions.
2. **Mobile first.** Design and write CSS for ~360px first, then enhance with
   `min-width` media queries.
3. **Few steps, clear choices.** Every screen has one primary action.
4. **Content first.** Book covers and titles carry the interface; chrome stays
   quiet.
5. **Accessible by default.** WCAG 2.2 AA contrast, keyboard navigation, visible
   focus, and reduced-motion support.

## 2. Brand

| Item | Value |
|---|---|
| Product name | IF Explore |
| Recommendation flow name | Descobrir minhas leituras |
| Institutional subtitle | Biblioteca Roberval Cardoso · IF Sudeste MG – Campus Barbacena |
| Official library site | `https://biblioteca.barbacena.ifsudestemg.edu.br/cgi-bin/wxis.exe?IsisScript=phl82.xis&cipar=phl82.cip&lang=por` |

The brand mark is a grid of rounded squares in the institutional green with one
red circle at the top-left, a reference to the Instituto Federal mark (see the
wireframes). Implement it as an inline SVG component (`BrandMark.vue`) with an
accessible name only when it is not accompanied by the text "IF Explore".
The red (`--color-brand-accent`) appears only in the brand mark.

Voice (pt-BR): warm, direct, and inviting; address the reader as "você"; avoid
jargon such as "onboarding" or "algoritmo" in the interface. Prefer gender-neutral
phrasing ("Boas-vindas", not "Bem-vindo").

## 3. Color

All colors are CSS custom properties defined in `src/index.css`: the palette on
`:root` and the semantic tokens in the Tailwind `@theme static` block, which also
exposes them as utilities (`bg-surface`, `text-primary`, `border-border`).
Components use **semantic tokens only**; raw palette values appear only in the
token definitions.

### 3.1 Palette (from the moodboard)

| Token | Hex | Name |
|---|---|---|
| `--palette-green-900` | `#174D3B` | Verde institucional |
| `--palette-green-700` | `#356B56` | Verde musgo |
| `--palette-green-300` | `#91A99B` | Verde sálvia |
| `--palette-paper` | `#F6F2E9` | Creme papel |
| `--palette-sand` | `#DED4C3` | Areia |
| `--palette-charcoal` | `#242722` | Carvão |
| `--palette-red` | `#C8191E` | Brand mark only |

### 3.2 Semantic tokens

| Semantic token | Light | Dark | Use |
|---|---|---|---|
| `--color-bg` | `#EEE8DC` | `#1A1D19` | Page background |
| `--color-surface` | `#FBF8F2` | `#242722` | Cards, sheets, header |
| `--color-surface-muted` | `#E2D7C5` | `#2D312B` | Inputs, skeletons, unselected chips |
| `--color-border` | `#C8BBA6` | `#4D544A` | Dividers, outlines |
| `--color-border-strong` | `#DED4C3` | `#737B6D` | Form field outlines (3:1 on surface in dark) |
| `--color-chip-border` | transparent | `#4D544A` | Unselected chip outline |
| `--color-text` | `#242722` | `#F0EBE0` | Primary text |
| `--color-text-muted` | `#4B5148` | `#B4B9AE` | Secondary text, metadata |
| `--color-primary` | `#174D3B` | `#6CC196` | Primary buttons, selected states, links |
| `--color-primary-hover` | `#356B56` | `#7FCCA3` | Hover/active of primary |
| `--color-on-primary` | `#FBF8F2` | `#0F1D16` | Text/icons over primary |
| `--color-primary-soft` | `#DCE6DF` | `#2B4A3B` | Selected chip background, highlights |
| `--color-on-primary-soft` | `#174D3B` | `#9CDCBA` | Text/icons over primary-soft (the "Como funciona" icons use `--color-text` in dark) |
| `--color-focus` | `#356B56` | `#6CC196` | Focus ring |
| `--color-success` | `#2F6B47` | `#8FCBA5` | "Disponível" |
| `--color-warning` | `#8A4B1F` | `#E0A878` | "Emprestado" |
| `--color-danger` | `#A3262A` | `#F08C8C` | Errors |
| `--color-brand-accent` | `#C8191E` | `#E0484C` | Brand mark circle only |

Each semantic token is declared once with `light-dark(<light>, <dark>)`. By
default the theme follows `prefers-color-scheme`; the header toggle
(`ThemeToggle.vue`, `useColorTheme()`) stores the visitor's choice in
`localStorage` (`if-explore:theme`) and sets `data-theme="light|dark"` on
`<html>`, which forces `color-scheme`. An inline script in `index.html` applies
the stored choice before rendering to avoid a flash. Check every new
token pair for at least 4.5:1 contrast (3:1 for large text and UI outlines).

### 3.3 Cover colors

Generated covers (section 7.4) use a fixed set of deep tones so the shelf feels
like a classic library. They are decorative, so the same values serve both
themes:

`#174D3B` green · `#356B56` moss · `#2E5A6B` petrol · `#6E2F3A` wine ·
`#8A4B1F` terracotta · `#3E3A5C` indigo · `#5C5A2E` olive · `#242722` charcoal.

Text on covers is `#F6F2E9`. Pick the tone deterministically from the book id
(stable hash), so a book always has the same cover.

Never communicate state with color alone: pair it with text, an icon, or a
change in shape (for example a check mark on selected items).

## 4. Typography

Fonts are self-hosted as `.woff2` files in `public/fonts/` and declared with
`@font-face` (`font-display: swap`) in `src/index.css`. Do not load fonts from
external CDNs. Preload only the body font's regular weight in `index.html`.

| Role | Family | Fallback stack | Weights |
|---|---|---|---|
| Display / headings | Libre Caslon Text | `Georgia, 'Times New Roman', serif` | 400, 400 italic, 700 |
| UI / body | Inter (variable) | `system-ui, -apple-system, 'Segoe UI', sans-serif` | 400–700 |

Tokens: `--font-display`, `--font-body`.

Type scale (fluid, mobile → desktop):

| Token | Size | Line height | Family / use |
|---|---|---|---|
| `--text-display` | `clamp(2.25rem, 1.6rem + 3vw, 3.75rem)` | 1.05 | Display; welcome title |
| `--text-h1` | `clamp(1.75rem, 1.4rem + 1.6vw, 2.5rem)` | 1.15 | Display; view titles |
| `--text-h2` | `clamp(1.375rem, 1.2rem + 0.8vw, 1.75rem)` | 1.2 | Display; section/shelf titles |
| `--text-h3` | `1.125rem` | 1.3 | Body 600; card titles |
| `--text-body` | `1rem` | 1.55 | Body 400 |
| `--text-small` | `0.875rem` | 1.45 | Body; metadata |
| `--text-caption` | `0.75rem` | 1.4 | Body 600, `letter-spacing: 0.08em`, uppercase; eyebrows and labels |

Rules:

- Serif for titles, quotes, and book titles on covers; sans-serif for everything
  interactive (buttons, chips, inputs, metadata).
- Use the uppercase caption style for eyebrows above titles ("BIBLIOTECA ROBERVAL
  CARDOSO"), echoing the moodboard.
- Italic serif is reserved for quotes and small emphasis inside display titles.
- Keep paragraph width at or below `65ch`.
- Never go below `0.75rem`.

## 5. Spacing, layout, and breakpoints

### 5.1 Spacing

4px base scale: `--space-1` 4px, `--space-2` 8px, `--space-3` 12px,
`--space-4` 16px, `--space-5` 24px, `--space-6` 32px, `--space-7` 48px,
`--space-8` 64px, `--space-9` 96px. Use only these values for margins, paddings,
and gaps. Tailwind spacing utilities use the same 4px base, so the step names
differ: `--space-1` to `--space-4` are `1` to `4`, `--space-5` is `6`,
`--space-6` is `8`, `--space-7` is `12`, `--space-8` is `16`, and `--space-9` is
`24` (for example, `gap-6` equals `var(--space-5)`).

### 5.2 Breakpoints (mobile first, `min-width`)

| Name | Width | Typical change |
|---|---|---|
| base | 0 | Single column, 16px gutter, sticky bottom action bars |
| `sm` | 600px | Two-column grids, 24px gutter |
| `md` | 900px | Side-by-side hero, actions move inline, shelf arrow buttons |
| `lg` | 1200px | Max content width reached, 32px gutter |

CSS custom properties cannot be used inside media queries; write the literal
widths above and keep this table as the single source. The Tailwind `sm:`,
`md:`, and `lg:` variants use these same widths (`--breakpoint-*` in
`src/index.css`).

### 5.3 Containers

- `.container`: `width: min(100% - 2 * var(--gutter), 1200px); margin-inline: auto;`
  with `--gutter` 16px → 24px (`sm`) → 32px (`lg`).
- Narrow reading/focus content (welcome text): max 720px.
- Horizontal page scroll is never allowed. Shelves scroll inside themselves.
- Use `min-height: 100dvh` for full-screen views and respect safe areas
  (`env(safe-area-inset-bottom)`) on sticky bottom bars.

## 6. Shape, elevation, and motion

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 6px | Inputs, small badges |
| `--radius-md` | 12px | Cards, panels |
| `--radius-lg` | 20px | Sheets, hero panels |
| `--radius-pill` | 999px | Buttons, chips, search bar |
| `--radius-cover` | 3px 6px 6px 3px | Book covers (spine side tighter) |
| `--shadow-sm` | `0 1px 2px rgb(36 39 34 / 0.08)` | Cards at rest |
| `--shadow-md` | `0 6px 20px rgb(36 39 34 / 0.12)` | Covers, hover, sticky bars |
| `--duration-fast` | 150ms | Hover, press, chip toggle |
| `--duration-base` | 250ms | Step transitions, reveal |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | All transitions |

In dark mode shadows lose meaning; rely on `--color-border` and surface contrast.

Motion is functional and short: fades/slides of 8–16px for panels and dialogs,
a slight lift on hover (`translateY(-2px)`) for covers, a scale press (`0.97`)
on buttons. Wrap all non-essential motion in
`@media (prefers-reduced-motion: no-preference)`.

## 7. Components

Shared components live in `src/components/`; feature-only components stay in
their feature. Build only what a view needs; this list defines how each element
must look when it is built.

### 7.1 Buttons

Global classes in `src/index.css`, applicable to `<button>`, `<a>`, and
`<RouterLink>` (do not wrap them in a component without a concrete benefit):

- `.button` base: pill, min-height 48px (44px for `.button--small`), padding
  `0 var(--space-5)`, body font 600, inline icon gap `var(--space-2)`.
- `.button--primary`: `--color-primary` fill, `--color-on-primary` text. One per
  screen region. A simple trailing arrow icon, with no circle, inherits the text color.
- `.button--secondary`: transparent, 1.5px `--color-primary` border.
- `.button--ghost`: text only, for tertiary actions ("Pular", "Voltar").
- Disabled: 45% opacity, `cursor: not-allowed`, and keep it focusable only if an
  explanation is shown next to it; prefer explaining why the action is not yet
  available ("Escolha pelo menos 1 área").
  In dark mode, disabled buttons drop the opacity and use `--color-surface-muted`
  with `--color-text-muted` and a `--color-border` outline (6.6:1), because
  45% opacity over the dark surface was unreadable (2.8:1).

### 7.2 Chips (`SelectableChip.vue`)

Toggle chips for areas, courses, genres, and filters. Pill shape, min-height
40px, `--color-surface-muted` background at rest; selected state uses
`--color-primary-soft` background, `--color-primary` border, `--color-on-primary-soft` text, **and** a
leading check icon. Render as `<button type="button" aria-pressed>`. Group chips
in a `<fieldset>` with a `<legend>` and wrap them with `flex-wrap` and
`gap: var(--space-2)`.

The check slot is reserved in every chip (invisible when unselected) and the
font weight does not change, so selecting never changes the chip width or
reflows the row. Labels stay on one line and truncate, with the full name in
`title` when the visible label is abbreviated.

A chip row that scrolls sideways on mobile shows a one-time hint when it first
overflows: a soft fade of the page background at the right edge with a thin
`--color-primary` chevron nudging forward. It is decorative (`aria-hidden`),
never blocks touch (`pointer-events: none`), disappears on the first interaction
or after a few seconds, and shows once per browser. With
`prefers-reduced-motion: reduce` the chevron does not move.

### 7.3 Inputs and search

The search field is a pill with a leading magnifier icon, a clear button when it
has text, `type="search"`, a visible `<label>` (visually hidden is acceptable when
the placeholder and icon make the purpose obvious), and min-height 48px. On
hover the border changes to `--color-primary-hover`. On focus it changes to
`--color-primary` with a soft 3px `--color-primary` outline at 30% opacity and no
offset, instead of the default focus ring (see §8).

### 7.4 Book cover (`BookCover.vue`)

There are no cover images. Generate a typographic cover:

- Aspect ratio 2:3, `--radius-cover`, `--shadow-md`.
- Background from the cover colors (section 3.3) chosen by the book id.
- A darker 6% spine band on the left edge and a thin inner border inset by 6px
  (classic edition look).
- Small uppercase author at the top, serif title centered (line-clamped to 4
  lines, size relative to the cover width using container query units), and a
  small ornament or rule.
- Decorative: `aria-hidden="true"` when the title is also rendered as text next to
  it; otherwise give it `role="img"` and an `aria-label` with the title and
  author.

### 7.5 Book card

Cover on top, then title (`--text-h3`, two-line clamp), author (`--text-small`,
muted, one line), and an availability badge (`AvailabilityBadge.vue`). The
shared `BookCard.vue` is a link to the book page (`/books/:id`): the whole card is
the link, its accessible name is the title, hover lifts the cover slightly and
underlines the title (hover-capable devices only). A small badge with an up-right arrow
stays on the cover's top-right corner on every device, because touch screens have
no hover cue. Do not use the external-link icon here: the link stays in the app. On
hover or keyboard focus, the badge grows to the left to reveal "Explorar", keeping
its background, and the arrow grows slightly. On the mobile featured shelf, the
centered book keeps the badge expanded. In selection contexts (onboarding)
the whole card becomes a toggle button with `aria-pressed`, a selected outline
(3px `--color-primary`), and a check badge on the cover.

### 7.6 Badges

Small pill with a dot plus text, `--text-caption` without uppercase:
"Disponível" (`--color-success`) and "Emprestado" (`--color-warning`).

### 7.7 Header (`AppHeader.vue`)

Single header, no bottom navigation bar. It shows the two ways to find a book
as peers and keeps everything else in one menu. In focus mode (`focus` prop, used
by the onboarding) the tabs are hidden and only the brand and the menu remain.

- Left: brand mark + "IF Explore", always a link to the welcome view (`/`).
- Main navigation (`<nav>`): two tabs, "Para você" (library icon) and
  "Catálogo completo" (search icon), both icons in `--color-primary`. "Para você"
  links to `/home` with saved preferences and to `/onboarding` without them
  (`/home` redirects visitors without preferences); it is current on `/home` and
  `/onboarding`. "Catálogo completo" links to `/catalog` and is current there. The current tab gets
  `aria-current="page"` and a solid `--color-primary` pill with
  `--color-on-primary` text and icon; the other tabs show a muted label and icon
  (`--color-text-muted`), so the current state keeps at least 8:1 text contrast
  and 6:1 between the pill and the track in both themes. Other views (welcome,
  book) have no current tab. Current state follows the path, not the query
  (custom `RouterLink`s).
  From `sm` (600px) the tabs sit centered in a three-column grid on the header
  row; below that they take a second, full-width row as a two-column track on
  `--color-surface-muted`, always visible (no hamburger navigation).
- Right: the menu button (three lines, `HeaderMenu.vue`, `aria-expanded`/
  `aria-controls`), a disclosure, not an ARIA menu. Its panel drops below the
  button (`--color-surface`, border, `--shadow-md`, max 18rem wide) and holds:
  "Ajustar preferências" ("Definir preferências" without saved preferences, link
  to `/onboarding`), "Tema escuro" (`ThemeToggle.vue`, a
  `role="switch"` row with an on/off track), and, after a divider, "Sobre o IF
  Explore" (`/#about-section`). It closes on navigation, Escape (focus returns to
  the button), a tap outside, or focus leaving the panel.
- Switching tabs is animated with the View Transitions API
  (`src/lib/tab-transition.ts`, CSS at the end of `src/index.css`), only between
  the two tabs' views (`/home` or `/onboarding` and `/catalog`): the header stays
  still and immediately shows the destination state (the solid pill would lose
  its contrast while sliding under a label still on the light track), and the
  page slides toward the chosen tab ("Para você" is left, "Catálogo completo" right;
  browser back/forward follow the same direction). Duration `--duration-page`
  (350ms) with `--ease-standard`. With `prefers-reduced-motion: reduce` the page
  only crossfades. Browsers without the API, and every other navigation, stay
  instant. Every view that can be a destination must avoid horizontal overflow
  while it mounts: a viewport wider than the screen cancels the transition.

Height 64px from `sm` (two rows below it), `--color-surface` with no border,
always above page content (`z-20`), sticky on the home, catalog, and book
pages, static elsewhere.

### 7.7.1 Footer (`AppFooter.vue`)

Shared footer on the welcome, home, and book pages (not on the onboarding,
which stays a focus flow). Surface background, no border, small muted text,
links without underline until hover. Columns: about the project (brand, short
description, note that the official catalog is still where loans happen),
library (name, hours, email, catalog link), campus (`<address>`, phone, email,
"Fale conosco" and campus site), IF Sudeste MG social networks, and "Desenvolvido
por". Bottom bar: copyright and a notice that catalog data is updated daily
from the library catalog. Contact data lives in `src/lib/campus-info.ts` (source: the campus
"Fale conosco" page). External links use `ExternalLink.vue` (new tab, icon,
screen-reader hint). Layout: 1 column at base, 2 at `sm`, 3 at `md` with the
about block on its own row, 4 at `lg`.

### 7.7.2 Scroll-to-top button (`ScrollToTopButton.vue`)

Floating icon-only button rendered once in `App.vue`, so it is available on every
view. It appears after the page scrolls more than 400px and returns to the top,
smoothly unless `prefers-reduced-motion: reduce` is set. A 48px circle with
`--color-primary` fill, `--color-on-primary` icon, `--color-primary-hover` on
hover, and `--shadow-md`, fixed at the bottom end corner (`z-30`), 16px from the
bottom and 16px from the side (24px from `sm`). Its accessible name comes from
`common.scrollToTop`. Fixed or sticky bars at the bottom of the screen declare
`data-bottom-overlay` so the button moves above them, keeping a 16px gap, while
they overlap it.

### 7.8 Icons

Line icons, 24px grid, 1.5px stroke, round caps and joins, `currentColor`, in the
style of the moodboard iconography (open book, bookmark, shelf, sparkle, search,
arrow, check, close, sliders). Implement as small SVG components in
`src/components/icons/` only when used. No icon library. Decorative icons get
`aria-hidden="true"`; icon-only buttons need an `aria-label` and a 44×44px hit
area.

### 7.9 Feedback states

- **Loading:** skeletons with the final shape (cover rectangles, text bars) and a
  subtle shimmer under `prefers-reduced-motion: no-preference`; never a lone
  spinner for content areas.
- **Empty:** an icon, a short serif sentence, a helpful explanation, and an action.
- **Error:** text in `--color-danger` plus an icon and a retry action; announce
  with `role="alert"`.
- Every screen that loads from the API handles loading, empty, and error states.
  Requests that the visitor can supersede (search, onboarding candidates) are
  canceled when a newer one starts, so a late response never replaces a newer one.

### 7.10 Editorial suggestion card (`AiSuggestionCard.vue`)

The three AI suggestions on the home use an editorial card with its own palette.
The band is scoped to `AiSuggestionShelf.vue`, which redefines the semantic
tokens locally with `light-dark()`: in the light theme the band is sand
(`#E9E1D1`), the cards are paper `#FBF8F2`, the accents are the institutional
green `#174D3B` and the text is charcoal; in the dark theme they keep background
`#171D18`, card `#202720`, border `#455347`, mint `#79CDA4`, text `#F3F0E7`,
secondary text `#C2C9BF`, and dark text over the CTA `#102219`.

- Shelf layout: below 1200px the cards are a horizontal carousel with
  scroll snapping (`w-[min(92%,23rem)]`, bleeding to the shelf edges), one dot
  per card below the track, like the home shelves; from 1200px they sit three
  in one row, with no horizontal scroll and no dots.
- Card on mobile: vertical, padding `--space-3`, gap `--space-3`, radius
  `--radius-md`, 1px border, stretched to the tallest card. Order: category,
  cover, title, author/year/status, narrative hook.
- Card from 1200px: horizontal, 112px cover on the left, text on the right,
  padding and column gap `--space-4`, with the footer (availability + CTA) at
  the bottom.
- Cover: `object-fit: contain` (the whole catalog image, never cropped). On
  mobile it takes 76% of the card width (max 240px), with the same "Explorar"
  badge used by the shelf cards; the generated cover text is slightly smaller.
  From 1200px it is the 112px thumbnail and has no badge. There is no favorites
  feature.
- Text: accent uppercase caption for up to two genres (area as fallback), wrapping
  instead of truncating; serif title at `--text-body` on mobile and `--text-h3`
  from 1200px; author/year plus the availability badge on mobile; and a short
  narrative hook in serif with a small accent sparkle. The AI writes the hook from
  the synopsis in the same recommendation call; when it did not provide one, the
  card uses a short excerpt of the catalog synopsis. It never uses the AI's
  generic "you liked X" reason.
- CTA: none on mobile — the "Explorar" badge and the whole card link carry the
  action. From 1200px, the footer has the availability badge and the "Ver livro"
  text link. The title link stretches over the whole card, so the CTA is a visual
  cue, not a separate control. Focus outlines the whole card.

## 8. Accessibility

- One `<h1>` per view; logical heading order; landmarks (`header`, `main`,
  `nav`, `footer`).
- Visible focus ring on every interactive element:
  `outline: 2px solid var(--color-focus); outline-offset: 2px` via
  `:focus-visible`. The search field is the exception: its focus state is
  described in §7.3.
- Touch targets ≥ 44×44px.
- Closing a dialog returns focus to the control that opened it.
- Live counters (for example "2 de 3 escolhidos") use `aria-live="polite"`.
- Horizontal shelves are keyboard reachable (`tabindex="0"` on the scroll region
  with an accessible name, or focusable items inside) and have arrow buttons at
  `md`+.
- Respect `prefers-reduced-motion` and `prefers-color-scheme`.
- `lang="pt-BR"` on `<html>` and a meaningful `<title>` per route.

## 9. Content and internationalization

- All interface text lives in `vue-i18n` resources (`src/locales/pt-BR.ts`), with
  keys grouped by feature (`welcome.*`, `onboarding.*`, `home.*`, `common.*`).
  Only pt-BR is supported.
- Catalog content (titles, authors, synopses) is data from the API, not interface
  text. The catalog stores names as "SOBRENOME, Nome" and subjects in uppercase:
  format them for display with `src/lib/catalog-format.ts` (`formatAuthors`,
  `formatSubject`) and keep the original values for filters and comparisons.
- Format numbers and dates with `Intl` through vue-i18n.

## 10. Shared domain and data

These contracts are used by more than one feature and therefore live in shared
directories (see `docs/project-guidelines.md`):

| Concern | Location |
|---|---|
| `Book`, `KnowledgeArea`, `Course`, `LiteraryGenre` types | `src/models/` |
| Catalog access (API) | `src/services/catalog-service.ts` |
| API response validation | `src/services/catalog-parsers.ts` |
| Display formatting of catalog text | `src/lib/catalog-format.ts` |
| `ReadingPreferences` type | `src/models/reading-preferences.ts` |
| Preferences persistence | `src/services/preferences-storage.ts` |
| Reactive preferences access | `src/composables/useReadingPreferences.ts` |

### 10.1 Taxonomy

- **Knowledge areas (mandatory choice):** Ciências Exatas e da Terra, Ciências
  Biológicas, Ciências Agrárias, Ciências da Saúde, Ciências Humanas, Ciências
  Sociais Aplicadas, Tecnologia e Computação, Linguagens, Letras e Artes.
- **Campus courses (optional refinement):** each course belongs to one area and
  one level (`integrated`, `technical`, `undergraduate`, `graduate`). The list
  mirrors ifsudestemg.edu.br/barbacena/cursos (checked October 2026) and keeps
  courses with suspended intakes, since they still have enrolled students:
  - Técnico integrado: Agroindústria, Agropecuária, Alimentos, Hospedagem, Química.
  - Técnico concomitante/subsequente: Enfermagem, Eventos, Informática, Meio
    Ambiente, Segurança do Trabalho, Agropecuária (EaD).
  - Graduação: Bacharelados em Administração, Agronomia, Educação Física, Gestão
    Ambiental, Nutrição, Sistemas de Informação; Licenciaturas em Ciências
    Biológicas, Educação Física, Química; Tecnologias em Alimentos, Gestão de
    Turismo (presencial e EaD), Sistemas para Internet.
  - Pós-graduação: Especialização em Áreas Naturais Protegidas.
- **Literary genres (filters of the onboarding wall of covers):** Romance, Aventura, Suspense e mistério,
  Fantasia, Ficção científica, Terror, Poesia, Clássicos brasileiros, Biografias e
  memórias, Quadrinhos, Humor, Crônicas e contos.

### 10.2 Book model

`Book` (`src/models/book.ts`) mirrors the API contract: lists, shelves, and
search results use `Book`; the book page uses `BookDetail`, which adds credits,
digital files (`links`), notes, and other record fields. Fields the catalog lacks
arrive as `null` (`year`, `pages`, `publisher`, `synopsis`, `callNumber`,
`coverUrl`, `areaId`), and screens must hide them instead of showing a
placeholder. `copies` is `null` until the API has read the title's copies: show
the neutral "Consulte na biblioteca" badge, not "Emprestado". Otherwise
`copies.status` is computed by the API and the badge only maps it to a label
("Disponível", "Consulta local", "Emprestado", "Indisponível", "Verifique a
disponibilidade", "Sem exemplar físico"). `copies.available` (the exact free
count) is `null` except right after the live check of the book page.

Search, related books, recommendation shelves, AI suggestions, and onboarding
candidates are computed by the API over the whole collection; the frontend does
not rank books.

### 10.3 Preferences persistence

- `localStorage` key `if-explore:preferences`, JSON with a `version: 1` field.
- Shape: `{ version, areaIds, courseIds, seedBookIds, studyBookIds, genreIds, updatedAt }`.
  `seedBookIds` holds the 3 required titles (genre wall) and `studyBookIds` up
  to 3 optional titles (course/area wall); data saved before `studyBookIds`
  existed is read as an empty list.
- Data read from storage is untrusted: parse as `unknown`, validate the shape,
  and treat invalid data as "no preferences". Consumers ignore ids that no
  longer exist in the catalog.
- Wrap every storage access in `try/catch` (private mode, blocked storage);
  the app must work in-memory if storage fails.
- "Has preferences" means three seed books; areas, courses, genres, and study
  books are optional.
- `toProfileBody` merges both book lists into `seedBookIds` for the API, so the
  optional picks also feed the shelves and never come back as recommendations.
- Tell the visitor, in the interface, that preferences stay only in this browser.

## 11. Routes and flow

| Path | View | Notes |
|---|---|---|
| `/` | `features/welcome/views/WelcomeView.vue` | Entry point |
| `/onboarding` | `features/onboarding/views/TasteOnboardingView.vue` | Genre wall, focus mode |
| `/onboarding?step=areas` | `features/onboarding/views/TasteOnboardingView.vue` | Optional course/area wall, focus mode |
| `/home` | `features/home/views/HomeView.vue` | Guard: redirect to `/` without preferences |
| `/catalog` | `features/catalog/views/CatalogView.vue` | No guard; search, filters, and sort live in the query |
| `/books/:id` | `features/book-detail/views/BookDetailView.vue` | No guard; unknown ids show a not-found state |

Flow: welcome → onboarding (3 titles from a wall of covers filtered by genre,
then, optionally, up to 3 more filtered by course or area) → home. Returning
visitors with saved preferences can go straight from the welcome to the home or
restart the flow, with previous answers pre-filled. From any book card, the
visitor opens the book page, whose related shelf leads to other books.
