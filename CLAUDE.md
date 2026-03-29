# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Important: Next.js version notice

This project uses **Next.js 16.2.1**, which contains breaking changes from earlier versions. APIs, conventions, and file structure may differ from training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code and heed deprecation notices.

## Commands

All commands must be run from the `web-app/` directory.

```bash
npm run dev      # Start dev server (uses webpack, NOT Turbopack)
npm run build    # Production build
npm run start    # Run production build
npm run lint     # ESLint check
```

> Turbopack is explicitly disabled via `--webpack` flag and `next.config.ts`. This is a workaround for Turbopack's Rust-based path parser failing on Vietnamese characters in the project directory path.

## Environment variables

Copy `.env.local.example` to `.env.local` and fill in:

```
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
NEXT_PUBLIC_FIREBASE_APP_ID
GEMINI_API_KEY          # Server-side only (no NEXT_PUBLIC_ prefix)
```

Firestore Database must be manually created in Firebase Console before inventory/finance pages will work.

## Architecture

### Core data flow (event sourcing)

User input (text) → `POST /api/parse` (Gemini AI) → `ParsedRow[]` (pending review in UI) → user confirms → `confirmSystemEvent()` → Firestore batch commit applying domain side effects atomically.

If Gemini is unavailable, `nhap-lieu/page.tsx` falls back to a local `ruleBasedParse()` function that uses regex patterns for Vietnamese construction material keywords.

### Firestore collections

| Collection | Purpose |
|---|---|
| `confirmed_events` | Source of truth — all applied `SystemEvent` records |
| `parsed_logs` | AI-parsed events pending or confirmed (status tracking) |
| `inventory` | Per-material stock levels (document ID = lowercase material name) |
| `finance/overview` | Single doc with `total_spent` aggregate |
| `suppliers` | Per-supplier spend totals (document ID = lowercase supplier name) |
| `budgets` | Per-task budget allocations |

Inventory and finance are updated via `increment()` operations inside a `WriteBatch` — never by reading and writing local state.

### Services (`src/lib/services/`)

- **`eventEngine.ts`** — `confirmSystemEvent()`: transitions a `SystemEvent` from `pending_review` → `confirmed`, then calls both domain services and commits everything atomically in one Firestore batch.
- **`inventoryService.ts`** — `applyInventoryLogic()`: handles `material_delivery` (+qty) and `material_usage` (-qty). Also exports `getInventoryItems()` for the Kho page.
- **`financeService.ts`** — `applyFinanceLogic()`: handles `material_purchase` (increments `finance/overview.total_spent` and per-supplier totals) and `budget_set`. Also exports `getFinanceOverview()` and `getSuppliersStatus()`.

### Pages (App Router)

| Route | File | Description |
|---|---|---|
| `/` | `app/page.tsx` | Dashboard — summary cards, quick actions, reminder banner, recent activity (static mock data) |
| `/nhap-lieu` | `app/nhap-lieu/page.tsx` | AI chat input — full input/parse/confirm flow |
| `/kho` | `app/kho/page.tsx` | Inventory list with search, reads from Firestore |
| `/bao-cao` | `app/bao-cao/page.tsx` | Finance report — total spend + per-supplier breakdown |

### UI conventions

- **Icons**: Google Material Symbols Outlined (loaded via `<link>` in `layout.tsx`, not npm)
- **Fonts**: Lexend (`--font-lexend`) for headings/numbers, Public Sans (`--font-public-sans`) for body
- **Styling**: Tailwind CSS v4 with inline `style={}` for font overrides and icon sizes
- **Color palette**: Primary blue `#1a56db` / `#003fb1`, amber `#f59e0b`, red `#ba1a1a`, background `#f9f9ff`
- **Layout**: Fixed header (64–72px) + fixed `BottomNav` (88px) + scrollable `main` with appropriate padding
- **`BottomNav`**: Shared component used in all main pages. `/cai-dat` (settings) tab links to an unimplemented route.

### Type definitions (`src/types/schema.ts`)

`SystemEvent` is the canonical domain event. `EventType` values: `material_purchase`, `material_delivery`, `material_usage`, `budget_set`, `unknown`. `EventStatus` values: `pending_review`, `confirmed`, `corrected`.
