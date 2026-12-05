# CoRoute — Intelligent Campus Ride-Sharing Platform

CoRoute is a full-stack campus ride-sharing platform built for college students travelling from approved campus pickup points to major transit hubs (airports, railway stations, bus terminals, and city hubs). It pairs **AI-assisted landmark disambiguation** with a **deterministic, explainable ride ranking engine**, **MongoDB-transactional seat reservations**, **automatic waitlist promotion**, **transparent fare splitting**, and **real-time private group coordination chat**.

---

## Core Features

- **Verified Student Onboarding & Security**
  - College email registration (`.edu`, `.ac.in`, `.edu.in`), bcrypt password hashing, and HTTP-only `SameSite=Lax` HMAC-SHA256 JWT session cookies.
  - Email verification flow with verified student badges, password reset flow, account deactivation, and user blocking.
- **Database-Backed Approved Campus Pickup Landmarks**
  - GeoJSON `Point` coordinates with MongoDB `2dsphere` indexes.
  - Ride publishing strictly validates approved campus pickup landmarks (`isCampusPickup: true`) and canonical destinations.
- **Two-Stage Intelligent Destination Matching**
  - **Stage 1 (Candidate Retrieval):** Normalizes query -> checks exact landmark names -> stored aliases (e.g. `"CCU"`, `"HWH"`) -> token + Levenshtein fuzzy matching -> optional Gemini AI-assisted resolution when confidence is insufficient. Ambiguous destinations always trigger explicit student confirmation.
  - **Stage 2 (Deterministic Explainable Ranking):** Weighted scoring model:
    $$\text{finalScore} = (\text{destinationScore} \times 0.50) + (\text{timeScore} \times 0.30) + (\text{pickupScore} \times 0.20)$$
    with full component breakdown, overlap duration/percentage, and Haversine pickup distance in km.
  - **AI Guardrail:** AI never decides seat availability, booking approval, ride ownership, fare allocation, or access permissions.
- **Concurrency-Safe Transactional Booking & Waitlist**
  - Seat approvals and waitlist claims execute inside MongoDB multi-document transactions (`session.withTransaction`) with atomic conditional updates (`availableSeats: { $gte: seatsRequested }`), preventing last-seat race conditions.
  - Automatic waitlist queue compaction and seat-offer notifications when a confirmed passenger cancels.
- **Confirmed Ride Groups, Fare Splitting & Real-Time Chat**
  - Live estimated fare split (`perPersonFare = totalRideFare / confirmedRiderCount`), explicitly labeled as an estimate.
  - Private group coordination thread supporting **Socket.IO** (`server.js`) and **Server-Sent Events (SSE)** fallback for Vercel serverless, enforcing strict server-side group membership checks on every read/write/stream request.
  - Expiring & revocable host invite links, post-completion ratings, moderation reports, notification center, scheduled ride reminders, admin analytics dashboard, and sanitized audit logs.

---

## Architecture Overview

```text
src/
├── app/                     # Next.js App Router pages & Route Handlers (JavaScript only)
│   ├── api/                 # REST & SSE API routes (auth, landmarks, rides, requests, groups, admin, cron)
│   ├── rides/               # Discovery search + map, ride details, create/edit ride
│   ├── groups/              # Confirmed ride group details & real-time chat
│   ├── admin/               # Real MongoDB aggregation analytics, moderation, landmarks & audit logs
│   └── analytics/matching/  # Exact vs AI benchmark & Stage 2 scoring inspector
├── components/              # Reusable UI primitives, Navbar, RideCard, LeafletMap, GroupChatPanel
├── lib/                     # db.js, env.js, auth.js, rateLimit.js, audit.js, gemini.js, realtime.js, validators/
├── models/                  # 11 Mongoose models (User, Landmark, Ride, RideRequest, RideGroup, GroupMessage, ...)
└── services/                # matchingEngine.js, bookingService.js, fareService.js, waitlistService.js, reminderService.js
```

---

## Technology Stack

- **Frontend:** Next.js 15 App Router, React 19, JavaScript (no TypeScript), Tailwind CSS v4, Lucide Icons, Leaflet + OpenStreetMap
- **Backend:** Next.js Route Handlers, Node.js, Mongoose, MongoDB Atlas
- **Authentication & Validation:** HTTP-only signed JWT (`jose`), `bcryptjs`, `zod`, sliding-window rate limiter
- **AI & Realtime:** Google Gemini API (`@google/genai`), Socket.IO + SSE fallback
- **Testing:** Vitest, `mongodb-memory-server` (`MongoMemoryReplSet` for real transaction & race-condition tests)

---

## Database Design (MongoDB + Mongoose)

11 collections with ObjectId references, compound indexes, partial unique indexes, and `2dsphere` geospatial indexes:
- `User`, `Landmark` (`2dsphere`), `Ride`, `RideRequest` (partial unique active-request index), `RideGroup`, `GroupMessage`, `Notification` (sparse unique `dedupeKey` for idempotent reminders), `Rating` (unique `{ rideId, raterId, rateeId }`), `Report`, `AuditLog`, `MatchingLog`.

---

## Setup Instructions

### 1. Prerequisites
- Node.js 20+
- MongoDB Atlas cluster (Replica Set required for multi-document transactions)
- Optional: Google Gemini API key (`GEMINI_API_KEY`)

### 2. Install & Configure Environment
```bash
npm install
cp .env.example .env.local
```
Fill in `.env.local` (see Environment Variables below).

### 3. Seed Realistic Demo Data (Local Development Only)
```bash
npm run seed
```
The script prints the local demo user emails and uses `DEMO_SEED_PASSWORD` (if set in `.env.local`).

### 4. Run Development Server
Standard Next.js App Router (SSE real-time chat, Vercel-parity):
```bash
npm run dev
```
Or with custom Socket.IO server (`NEXT_PUBLIC_ENABLE_SOCKET_IO=true`):
```bash
npm run dev:socket
```

---

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB Atlas SRV connection string (replica set enabled) |
| `JWT_SECRET` | Yes (Prod) | Random 32+ character secret for signing HTTP-only session cookies |
| `NEXT_PUBLIC_APP_URL` | Yes | Canonical app URL (e.g. `http://localhost:3000` or Vercel domain) |
| `GEMINI_API_KEY` | Optional | Google Gemini API key for Stage 1 AI-assisted landmark fallback |
| `GEMINI_MODEL` | Optional | Gemini model ID (default: `gemini-2.5-flash`) |
| `GOOGLE_MAPS_API_KEY` | Optional | Google Cloud API key with **Places API (New)** enabled for real-world autocomplete & place details (falls back to MongoDB landmarks/aliases when omitted) |
| `ALLOWED_COLLEGE_DOMAINS` | Optional | Comma-separated academic domains (default: `.edu,.ac.in,.edu.in`) |
| `NEXT_PUBLIC_ENABLE_SOCKET_IO` | Optional | `true` when running `node server.js`; `false` on Vercel serverless (uses SSE) |
| `CRON_SECRET` | Optional | Bearer secret protecting `/api/cron/reminders` |
| `RESEND_API_KEY` | Optional | Resend API key for transactional verification & reset emails |
| `NEXT_PUBLIC_DEMO_MODE` | Optional | `true` only in local demo environments |

### Configuring Google Maps Places API (New)
1. In Google Cloud Console, enable **Places API (New)** for your project.
2. Create an API key restricted to **Places API (New)** (server-side; never expose this key in `NEXT_PUBLIC_*`).
3. Set `GOOGLE_MAPS_API_KEY=...` in `.env.local` (and in Vercel Project Environment Variables).
4. Selected Google Places are verified server-side via `POST /api/places/select` and cached/reused in MongoDB by `googlePlaceId` to prevent duplicate landmarks.

---

## API Documentation (Summary)

- **Auth & Users:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/verify-email`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET/PATCH /api/users/profile`, `POST /api/users/deactivate`, `POST /api/users/block`
- **Places, Landmarks & Matching:** `GET /api/places/autocomplete`, `POST /api/places/select`, `GET/POST /api/landmarks`, `PATCH /api/landmarks/[id]`, `POST /api/landmarks/resolve`, `POST /api/rides/match`, `GET/POST /api/analytics/matching`
- **Rides & Bookings:** `GET/POST /api/rides`, `GET/PATCH /api/rides/[id]`, `POST /api/rides/[id]/cancel`, `POST /api/rides/[id]/complete`, `GET /api/rides/mine`, `GET/POST /api/rides/[id]/requests`, `GET /api/requests/mine`, `POST /api/requests/[id]/approve`, `POST /api/requests/[id]/decline`, `POST /api/requests/[id]/cancel`, `POST /api/requests/[id]/claim`
- **Groups, Chat & Invites:** `GET/PATCH /api/groups/[groupId]`, `GET/POST /api/groups/[groupId]/messages`, `POST /api/groups/[groupId]/read`, `GET /api/groups/[groupId]/stream`, `GET/POST /api/groups/[groupId]/invites`, `DELETE /api/groups/[groupId]/invites/[inviteId]`, `POST /api/invites/[token]/join`
- **Trust, Notifications & Admin:** `GET/PATCH /api/notifications`, `POST /api/ratings`, `GET/POST /api/reports`, `GET/POST /api/cron/reminders`, `GET /api/admin/overview`, `GET /api/admin/reports`, `PATCH /api/admin/reports/[id]`, `GET /api/admin/users`, `PATCH /api/admin/users/[id]`, `GET /api/admin/audit-logs`, `GET /api/admin/activity`

---

## Testing Instructions

The test suite uses **Vitest** and **MongoDB Memory Replica Set** (`MongoMemoryReplSet`) so transactions and concurrency locks run against a real MongoDB engine:

```bash
npm test
```

Included suites:
- `tests/unit/matchingAndFare.test.js` — Destination normalization, alias/fuzzy matching, ambiguity detection, Haversine distance, time overlap, 50/30/20 ranking, and fare splitting.
- `tests/integration/bookingAndAuth.test.js` — Registration, email verification, login, campus-pickup validation, booking approval, cancellation, and strict group chat authorization.
- `tests/concurrency/lastSeatRace.test.js` — Parallel approvals & parallel waitlist claims competing for the final seat (verifies exactly 1 succeeds).
- `tests/acceptance/corouteFlows.test.js` — Ambiguous station confirmation, unseen alias matching, incompatible time window rejection, and fare recalculation.

---

## Deployment on Vercel

1. Push repository to GitHub and import into Vercel.
2. Set `MONGODB_URI` (MongoDB Atlas M0+ cluster — Atlas supports replica-set transactions out of the box), `JWT_SECRET`, `NEXT_PUBLIC_APP_URL`, `GEMINI_API_KEY`, `CRON_SECRET`, and `NEXT_PUBLIC_ENABLE_SOCKET_IO=false`.
3. `vercel.json` configures a daily Vercel Hobby-compatible Cron job (`0 6 * * *`) hitting `/api/cron/reminders?horizon=1440`, complemented by automatic 2-hour imminent reminder checks when users load notifications.
4. Build validation command: `npm run build`.

---

## Screenshots

- *Landing Page & Live Match Explainability Preview*
- *Two-Stage Ride Discovery with Candidate Confirmation & Leaflet Map*
- *Confirmed Ride Group, Dynamic Fare Split & Real-Time Chat*
- *Admin Analytics & Matching Benchmark Lab*

---

## Future Improvements

- Push notifications (Web Push / FCM) alongside in-app notification center.
- OSRM / Google Directions driving-route polylines & live ETA overlays.
- Automated college SSO (SAML / Google Workspace OAuth restricted by campus domain).
