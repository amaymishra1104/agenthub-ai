# Design System

AgentHub uses a grounded workspace visual system built around **"Answers with receipts."** — documents, retrieval status, and cited sources stay crisp and first-class without decorative noise.

## Colour Tokens (`app/globals.css`)

All semantic UI surfaces, text, borders, citations, and agent avatars derive from CSS variables in `app/globals.css` (`:root` for light mode, `.dark` for dark mode via `next-themes` class strategy with system default).

### Light Palette

| Token | Hex | Role |
| :--- | :--- | :--- |
| `--background` | `#F7F8F6` | Page canvas |
| `--card` / `--popover` | `#FFFFFF` | Cards, dialogs, sheets, top bars |
| `--foreground` | `#0F1713` | Primary body & heading text |
| `--muted` | `#EEF1EC` | Subtle surface fills & code blocks |
| `--muted-foreground` | `#5A675F` | Secondary labels & timestamps |
| `--border` | `#DDE3DC` | Hairline dividers & panel borders |
| `--input` | `#CBD3CB` | Form field borders |
| `--primary` | `#0B6B4F` | Primary CTAs, active indicators, user chat bubbles |
| `--primary-foreground` | `#FFFFFF` | Text on primary surfaces |
| `--ring` | `#0B6B4F` | Keyboard focus rings (`2px`, `2px` offset) |
| `--destructive` | `#C2352B` | Destructive actions & inline error alerts |
| `--citation` | `#FFF4D6` | Source citation chip fill |
| `--citation-foreground` | `#7A4B00` | Source citation chip text |
| `--citation-border` | `#F1D58A` | Source citation chip border |

### Dark Palette

| Token | Hex | Role |
| :--- | :--- | :--- |
| `--background` | `#0D1411` | Page canvas |
| `--card` / `--popover` | `#121B17` | Cards, dialogs, sheets, top bars |
| `--foreground` | `#E8EEE9` | Primary body & heading text |
| `--muted` | `#17211C` | Subtle surface fills & code blocks |
| `--muted-foreground` | `#9AA89F` | Secondary labels & timestamps |
| `--border` | `#25322B` | Hairline dividers & panel borders |
| `--input` | `#2F4037` | Form field borders |
| `--primary` | `#35C58B` | Primary CTAs, active indicators, user chat bubbles |
| `--primary-foreground` | `#08130E` | Text on primary surfaces |
| `--ring` | `#35C58B` | Keyboard focus rings (`2px`, `2px` offset) |
| `--destructive` | `#F06A5E` | Destructive text & alerts (paired with `#08130E` button foreground for `>= 4.5:1` contrast) |
| `--citation` | `#2B2108` | Source citation chip fill |
| `--citation-foreground` | `#F2C766` | Source citation chip text |
| `--citation-border` | `#4A3A12` | Source citation chip border |

### Agent Avatar Palette

Agent initials avatars derive their background deterministically from `agent.id` across six fixed high-contrast tokens (`--avatar-1` to `--avatar-6`, all `>= 6.3:1` against `#FFFFFF`): `#0B6B4F`, `#1E5B68`, `#8A5300`, `#A23E29`, `#475D34`, `#2E3A34`.

## Typography (`app/layout.tsx`)

Loaded via `next/font/google`:

- **Headings (`font-heading`):** Bricolage Grotesque (`600`, `700`) on `h1`–`h4` and key card/agent titles.
- **Body (`font-sans`):** Figtree (`400`, `500`, `600`), base `16px` size, `1.6` line height.
- **Monospace (`font-mono`):** Geist Mono (`400`, `500`), reserved strictly for counters, IDs, file sizes, similarity numbers, and code blocks/instructions.

## Radius & Spacing

- Base `--radius: 0.625rem` (`10px`)
- Inputs & buttons: `8px` (`rounded-md` / `--radius-md`)
- Cards, dialogs & chat panels: `12px` (`rounded-xl` / `--radius-xl`)
- Minimum interactive touch target: `44px` (`min-h-11` / `h-11`) on primary buttons, nav items, tabs, inputs, and mobile icon triggers.

## Components

Built on `radix-ui` primitives + `lucide-react` icons at a uniform `1.75` stroke width (`strokeWidth={1.75}`):

- **UI Primitives (`components/ui/`):** `button`, `dialog`, `dropdown-menu`, `input`, `label`, `progress`, `sheet`, `skeleton`, `sonner`, `tabs`, `textarea`, `tooltip`
- **Workspace Shell & Identity (`components/`):** `dashboard-shell.tsx`, `brand-mark.tsx`, `agent-avatar.tsx`, `theme-toggle.tsx`, `user-menu.tsx`, `theme-provider.tsx`
- **Landing & Auth (`components/`):** `example-chat-preview.tsx`, `auth-split-shell.tsx`
- **Dashboard & Agent Knowledge (`components/`):** `dashboard-agents-view.tsx`, `onboarding-checklist.tsx`, `create-agent-dialog.tsx`, `delete-agent-button.tsx`, `agent-configuration.tsx`, `knowledge-base.tsx`, `document-row.tsx`, `document-status-stepper.tsx`
- **Chat (`components/`):** `agent-chat.tsx`, `chat-conversation-sidebar.tsx`, `chat-message-item.tsx`, `chat-markdown.tsx`, `chat-empty-state.tsx`

## Do / Don't

**Do:**
- Use semantic Tailwind tokens (`bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `bg-citation`) for all surfaces and copy.
- Maintain `>= 4.5:1` contrast for all text pairs in light and dark modes.
- Keep Lucide icons sparse and uniform (`strokeWidth={1.75}`).
- Reserve boldness for the landing hero (`app/page.tsx`) and the centered chat workspace (`components/agent-chat.tsx`).
- Support keyboard navigation (`2px` visible `:focus-visible` ring), `aria-live` announcements, and `@media (prefers-reduced-motion: reduce)`.

**Don't:**
- Do not use purple/indigo/blue-violet gradients, gradient hero washes, or glassmorphism.
- Do not use all-caps tracked eyebrow labels, italic headline accent words, rows of marketing pill tags, or repeated identical 3-card feature grids.
- Do not use emojis or sparkle icons (`✦`) as UI icons.
- Do not reintroduce Inter, Geist Sans, Space Grotesk, Roboto, or hard-coded colour classes (`gray-*`, `black`, `white`).
- Do not render raw HTML in chat responses; Markdown must flow through `react-markdown` + `remark-gfm` + `rehype-sanitize`.
