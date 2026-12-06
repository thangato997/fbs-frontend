# `fbs-frontend` Engineering Guardrails

Mandatory technical rules for all contributors and AI coding agents working on `fbs-frontend` (`FE-01`..`FE-28`, `INT-01`..`INT-09`, `QA-01`, `QA-02`, `DOC-01`).

## 1. Tech Stack & Runtime Decisions

- **Runtime:** Node.js 26 LTS (`engines.node >= 26.0.0`, `.nvmrc = 26`).
- **Core:** React 19 + Vite + TypeScript (`strict: true`).
- **Styling & UI:** Tailwind CSS v4 (CSS-first `@theme` tokens in `src/styles/index.css` from Figma SanVe Design Language) + `shadcn/ui` + `lucide-react`.
- **Data & State:** `@tanstack/react-query` for server state, `zustand` (persisted in `sessionStorage` for booking flow) for client state, `react-hook-form` + `zod` for form validation.
- **API & Mock:** `openapi-typescript` + `openapi-fetch` + `msw` v2 (`openapi-msw`).
- **i18n & Testing:** `i18next` + `react-i18next` (`vi` default, `en` toggle), `Vitest` + `@testing-library/react`, `Playwright` for E2E smoke tests.

## 2. Single Source of Truth (`docs/openapi.yaml` & Figma)

- **Never hand-write API request/response interfaces.** Generate types from `docs/openapi.yaml` via `npm run api:generate` (`src/api/generated/schema.d.ts`) and consume them through `openapi-fetch`.
- **Do not modify `docs/` (`fbs-docs` submodule)** unless explicitly instructed on an `fbs-docs` ticket.
- **Keep UI aligned with Figma & `docs/wireframe-spec.md`** (All-in pricing upfront, 1016px desktop container, responsive 375px/768px/1440px, WCAG 2.1 AA contrast & keyboard navigation).

## 3. Anti-Conflict Structure (3 Contributors Working in Parallel)

- **Feature-first folders:** Keep feature code isolated inside `src/features/<module>/` (`auth`, `flight`, `booking`, `payment`, `mmb`, `member`, `admin`). Do not dump unrelated screens into a single folder.
- **Namespaced i18n files:** Split translations into `src/i18n/locales/{vi,en}/{common,auth,flight,booking,mmb,member,admin}.json` instead of a single giant JSON file.
- **Modular MSW handlers:** Split mocks into `src/mocks/handlers/{auth,flight,booking,payment,mmb,member,admin}.handlers.ts`. Support `VITE_MOCK_DISABLED_GROUPS` (comma-separated) so `INT-*` tickets can switch one module to the real backend while other modules stay mocked.

## 4. API Client & Auth Rules

- Always attach `Accept-Language` (`vi` | `en`) from `i18next.language`.
- Always attach `Authorization: Bearer <accessToken>` when logged in (even on `/public/bookings` so `user_id` & `saveToProfile` work).
- Attach `X-Booking-Token` for guest Manage My Booking routes and `Idempotency-Key` (UUIDv4 per intent) for booking/payment/refund/exchange mutations.
- Use a **Single-Flight Refresh Lock** for `POST /auth/refresh` on `401`, and **never** trigger JWT refresh for `401` errors coming from `/auth/*` or `X-Booking-Token` endpoints.

## 5. Domain & Formatting Rules

- **Currency (`VND`):** Use `formatVnd` (integer rounding, `1.850.000 ₫`).
- **Airport Local Time (`BR-14`):** Format flight times with the airport's IANA timezone (`@date-fns/tz` / `Intl.DateTimeFormat`), never the user's browser timezone. Show `+1 ngày` / `+1 day` badge when `dayOffset > 0`.
- **Passenger Name (`BR-06`):** Replace `đ/Đ -> d/D` **before** `.normalize('NFD')`, strip diacritics, and uppercase `[A-Z ]`.
- **Age & Passport (`BR-01`, `BR-02`, `BR-07`):** Calculate passenger age at each segment's departure date (`ADT >= 12`, `CHD 2-11`, `INF < 2`, `INF <= ADT`, `ADT + CHD <= 9`). International flights require passport expiry `>= 6 months` after the final segment arrival date.
- **TTL Countdown (`BR-08`):** Compute countdown using `calcServerClockOffset` from server response timestamps, not raw `Date.now()`.

## 6. Verification Gate

- Every PR must pass `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` with a clean `git status`.
