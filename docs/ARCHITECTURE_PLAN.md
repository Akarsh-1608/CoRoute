# CoRoute — Architecture, Schema, API, UI & Implementation Plan

## 1. Architecture Document

### 1.1 System Overview
CoRoute is a full-stack campus ride-sharing platform built on **Next.js App Router (JavaScript only)**, **MongoDB Atlas + Mongoose**, **HTTP-only cookie JWT authentication**, **Gemini AI-assisted landmark resolution**, **deterministic explainable ride ranking**, **transactional seat booking**, and **real-time group coordination chat**.

### 1.2 Architectural Layers
1. **Presentation Layer (`src/app/`, `src/components/`)**:
   - Server Components for initial page shells and SEO/landing layout.
   - Client Components for interactive search, two-stage destination confirmation, Leaflet pickup/destination maps, real-time group chat, notification center, and admin analytics charts.
   - Strict separation between reusable design-system primitives (`src/components/ui/`) and domain views.
2. **API & Authorization Layer (`src/app/api/`)**:
   - Next.js Route Handlers with standardized JSON envelope (`{ ok, data, error }`), Zod input validation, sliding-window rate limiting, and role/verification guards (`requireAuth`, `requireVerified`, `requireAdmin`).
   - Safe error handler stripping stack traces and secrets in production.
3. **Domain Services Layer (`src/services/`)**:
   - `matchingEngine.js`: Pure/modular two-stage destination resolution (normalization -> exact -> alias -> Levenshtein/token fuzzy -> Gemini fallback) and deterministic weighted ranking (`50% destination + 30% time overlap + 20% Haversine pickup proximity`).
   - `bookingService.js`: MongoDB multi-document transaction (`session.withTransaction`) with atomic conditional `findOneAndUpdate` (`availableSeats: { $gte: seatsRequested }`) to guarantee zero overselling under race conditions.
   - `waitlistService.js`: Queue management, automatic next-waitlist notification and claim/promotion workflow when a confirmed seat is released.
   - `fareService.js`: Deterministic fare splitting (`totalRideFare / confirmedRiderCount`) with recalculation hooks and clear "estimated split" labeling.
   - `notificationService.js` & `reminderService.js`: Persistent notification center + idempotent server-side upcoming ride reminder sweep (triggered via cron endpoint `/api/cron/reminders` or user session bootstrap).
4. **Data & Infrastructure Layer (`src/models/`, `src/lib/`)**:
   - Cached Mongoose connection singleton (`src/lib/db.js`) optimized for Vercel serverless hot-reloads.
   - `realtime.js`: Dual-mode real-time event bus supporting **Socket.IO** (when running custom `server.js` with WebSockets) and **Server-Sent Events (SSE)** (`/api/groups/[groupId]/stream`) on Vercel serverless, always enforcing server-side group membership checks.
   - `audit.js`: Immutable sanitized audit logging for rides, bookings, group membership, and admin moderation.

### 1.3 Security & AI Guardrails
- **HTTP-only `SameSite=Lax` Secure cookies** signed with HMAC-SHA256 (`jose`).
- **Passwords hashed with `bcryptjs`** (cost factor 12).
- **AI Isolation**: Gemini API is strictly confined to Stage 1 candidate landmark suggestion/disambiguation. AI never decides seat availability, booking approval, ride ownership, fare splits, or access permissions.
- **No sensitive leaks**: User projections exclude `passwordHash`, verification/reset tokens, and blocked lists from public/ride payloads. Unconfirmed users cannot read `GroupMessage`, `coordinationDetails`, or private invite group info.

---

## 2. Database Schema Plan (Mongoose / MongoDB Atlas)

1. **`User`**
   - `name`, `email` (unique, lowercase), `passwordHash`, `role` (`'student' | 'admin'`), `accountStatus` (`'active' | 'suspended' | 'deactivated'`)
   - `isVerified` (Boolean), `verifiedAt`, `verificationTokenHash`, `verificationExpiresAt`
   - `passwordResetTokenHash`, `passwordResetExpiresAt`
   - `profilePicture`, `preferredPickups` (`[ObjectId -> Landmark]`), `preferredDestinations` (`[ObjectId -> Landmark]`)
   - `travelPreferences`: `{ quietRide, luggageFlexible, genderPreference, notes }`
   - `ratingAverage`, `ratingCount`, `completedRidesCount`, `cancelledRidesCount`, `cancelledRequestsCount`
   - `blockedUsers` (`[ObjectId -> User]`), `recentRideIds` (`[ObjectId -> Ride]`), `searchHistory` (`[{ query, landmarkId, searchedAt }]`)
   - Indexes: `{ email: 1 }` unique, `{ role: 1, accountStatus: 1 }`.

2. **`Landmark`**
   - `name`, `normalizedName`, `category` (`'campus_gate' | 'campus_building' | 'hostel' | 'airport' | 'railway_station' | 'bus_terminal' | 'city_hub' | 'other'`)
   - `isCampusPickup` (Boolean), `isDestination` (Boolean), `isActive` (Boolean)
   - `latitude`, `longitude`, `location`: `{ type: 'Point', coordinates: [lng, lat] }` (`2dsphere` index)
   - `aliases` (`[String]`), `normalizedAliases` (`[String]`), `description`, `createdBy` (`ObjectId -> User`)
   - Indexes: `2dsphere` on `location`, `{ normalizedName: 1 }`, `{ normalizedAliases: 1 }`, `{ isCampusPickup: 1, isActive: 1 }`.

3. **`Ride`**
   - `hostId` (`ObjectId -> User`), `pickupLandmarkId` (`ObjectId -> Landmark`), `destinationLandmarkId` (`ObjectId -> Landmark`)
   - `destinationAliasesSnapshot` (`[String]`)
   - `departureDate` (String `YYYY-MM-DD`), `departureTime` (String `HH:mm`), `departureWindowStart` (Date), `departureWindowEnd` (Date)
   - `totalSeats` (Number >= 1), `availableSeats` (Number >= 0)
   - `totalEstimatedFare` (Number >= 0), `currency` (String, default `'INR'`)
   - `vehicleInfo`: `{ makeModel, color, plateMasked, vehicleType }`
   - `notes`, `status` (`'open' | 'full' | 'in_progress' | 'completed' | 'cancelled'`), `cancellationReason`, `cancelledAt`, `completedAt`
   - Indexes: `{ status: 1, departureWindowStart: 1 }`, `{ destinationLandmarkId: 1, status: 1 }`, `{ pickupLandmarkId: 1, status: 1 }`, `{ hostId: 1, createdAt: -1 }`.

4. **`RideRequest`**
   - `rideId` (`ObjectId -> Ride`), `passengerId` (`ObjectId -> User`), `seatsRequested` (Number >= 1)
   - `pickupLandmarkId` (`ObjectId -> Landmark`), `message`, `status` (`'pending' | 'approved' | 'declined' | 'cancelled' | 'waitlisted'`)
   - `waitlistPosition` (Number | null), `seatOfferedAt` (Date | null), `seatOfferExpiresAt` (Date | null)
   - `matchSnapshot`: `{ destinationScore, timeScore, pickupScore, finalScore, explanation }`
   - `reviewedBy`, `reviewedAt`, `cancelledAt`
   - Indexes: Partial unique `{ rideId: 1, passengerId: 1 }` where `status in ['pending', 'approved', 'waitlisted']`; `{ rideId: 1, status: 1, waitlistPosition: 1 }`; `{ passengerId: 1, createdAt: -1 }`.

5. **`RideGroup`**
   - `rideId` (unique `ObjectId -> Ride`), `hostId` (`ObjectId -> User`)
   - `members`: `[{ userId, seats, role: 'host'|'member', joinedAt }]`
   - `confirmedRiderCount` (Number >= 1), `totalFare`, `perPersonFare`, `fareExplanation`
   - `coordinationDetails`: `{ meetingSpotNotes, contactNote, departureNotes }`
   - `status` (`'active' | 'completed' | 'cancelled'`)
   - `inviteLinks`: `[{ tokenHash, label, createdBy, expiresAt, revokedAt, usesCount, maxUses }]`
   - Indexes: `{ rideId: 1 }` unique, `{ 'members.userId': 1 }`, `{ 'inviteLinks.tokenHash': 1 }`.

6. **`GroupMessage`**
   - `groupId` (`ObjectId -> RideGroup`), `rideId` (`ObjectId -> Ride`), `senderId` (`ObjectId -> User`)
   - `content`, `messageType` (`'text' | 'system'`), `readBy`: `[{ userId, readAt }]`
   - Indexes: `{ groupId: 1, createdAt: -1 }`.

7. **`Notification`**
   - `userId` (`ObjectId -> User`), `type`, `title`, `body`, `relatedRideId`, `relatedGroupId`, `relatedRequestId`, `isRead`, `readAt`, `dedupeKey` (sparse unique for idempotent reminders)
   - Indexes: `{ userId: 1, isRead: 1, createdAt: -1 }`, `{ dedupeKey: 1 }` unique sparse.

8. **`Rating`**
   - `rideId` (`ObjectId -> Ride`), `raterId` (`ObjectId -> User`), `rateeId` (`ObjectId -> User`), `roleRated` (`'host' | 'passenger'`), `score` (1..5), `comment`
   - Indexes: `{ rideId: 1, raterId: 1, rateeId: 1 }` unique.

9. **`Report`**
   - `reporterId` (`ObjectId -> User`), `targetType` (`'user' | 'ride' | 'message'`), `targetUserId`, `targetRideId`, `reasonCategory`, `description`, `status` (`'open' | 'under_review' | 'resolved' | 'dismissed'`), `resolutionNotes`, `reviewedBy`, `reviewedAt`
   - Indexes: `{ status: 1, createdAt: -1 }`.

10. **`AuditLog`**
    - `actorId` (`ObjectId -> User`), `actorRole`, `action`, `entityType`, `entityId`, `metadata` (sanitized), `createdAt`
    - Indexes: `{ entityType: 1, entityId: 1, createdAt: -1 }`, `{ actorId: 1, createdAt: -1 }`.

11. **`MatchingLog`** (for Matching Analytics & benchmarking)
    - `query`, `normalizedQuery`, `exactCandidates`, `aiCandidates`, `selectedLandmarkId`, `executionTimeMs`, `usedAi`, `topRideScores`, `createdAt`.

---

## 3. API Endpoint Plan

### Auth & Profile (`/api/auth/*`, `/api/users/*`)
- `POST /api/auth/register` — Register student, hash password, issue HTTP-only cookie + verification token
- `POST /api/auth/login` — Authenticate, issue HTTP-only cookie
- `POST /api/auth/logout` — Clear session cookie
- `GET /api/auth/me` — Current authenticated user profile
- `POST /api/auth/verify-email` — Verify college email token (plus dev verification endpoint when SMTP unconfigured)
- `POST /api/auth/forgot-password` & `POST /api/auth/reset-password` — Tokenized password reset
- `PATCH /api/users/profile` — Update profile, preferred pickups/destinations, travel preferences
- `POST /api/users/deactivate` — Deactivate own account
- `POST /api/users/block` — Block/unblock user

### Landmarks (`/api/landmarks/*`)
- `GET /api/landmarks` — List active landmarks (filter by `isCampusPickup`, `category`, `q`)
- `POST /api/landmarks` — Admin create landmark
- `PATCH /api/landmarks/[id]` — Admin update / toggle active status
- `POST /api/landmarks/resolve` — Stage 1 AI + alias + fuzzy landmark candidate resolution

### Rides & Search (`/api/rides/*`)
- `GET /api/rides` — Filterable ride list + pagination + sorting (or ranked search via Stage 2)
- `POST /api/rides` — Create ride (verified student, approved campus pickup validation)
- `GET /api/rides/[id]` — Ride details + tracks recently viewed
- `PATCH /api/rides/[id]` — Host edits ride (recalculates fare split & notifies confirmed members)
- `POST /api/rides/[id]/cancel` — Host cancels ride (releases/cancels requests, notifies all affected passengers)
- `POST /api/rides/[id]/complete` — Host marks ride completed (updates stats, unlocks ratings)
- `POST /api/rides/match` — Stage 2 deterministic explainable ranking against confirmed destination landmark + time window + pickup preference

### Seat Requests & Waitlist (`/api/requests/*`, `/api/rides/[id]/requests`)
- `POST /api/rides/[id]/requests` — Request seats or join waitlist if ride full
- `GET /api/rides/[id]/requests` — Host views incoming requests & waitlist
- `GET /api/requests/mine` — Student views their outgoing requests
- `POST /api/requests/[id]/approve` — Host atomically approves request (MongoDB transaction + seat decrement + RideGroup update + fare split)
- `POST /api/requests/[id]/decline` — Host declines request
- `POST /api/requests/[id]/cancel` — Passenger cancels pending/waitlisted/approved request (if approved, releases seat & notifies next waitlisted student)
- `POST /api/requests/[id]/claim` — Waitlisted student atomically claims newly released seat
- `POST /api/requests/[id]/promote` — Host promotes waitlisted student when seat available

### Ride Groups, Chat & Invites (`/api/groups/*`, `/api/invites/*`)
- `GET /api/groups/[groupId]` — Confirmed members & host only: group details, fare split, coordination details
- `PATCH /api/groups/[groupId]` — Host updates coordination details
- `GET /api/groups/[groupId]/messages` — Paginated message history (membership validated)
- `POST /api/groups/[groupId]/messages` — Send message, persist, broadcast via Socket.IO / SSE
- `POST /api/groups/[groupId]/read` — Mark group messages as read
- `GET /api/groups/[groupId]/stream` — SSE stream for real-time updates (Vercel compatible)
- `POST /api/groups/[groupId]/invites` — Host generates unique expiring invite token
- `DELETE /api/groups/[groupId]/invites/[inviteId]` — Host revokes invite
- `POST /api/invites/[token]/join` — Authenticated student validates invite & requests/joins seat

### Notifications, Ratings, Reports (`/api/notifications/*`, `/api/ratings`, `/api/reports`, `/api/cron/reminders`)
- `GET /api/notifications` & `PATCH /api/notifications/read`
- `POST /api/ratings` — Submit rating after completed ride (unique per ride/rater/ratee)
- `POST /api/reports` — Report user or ride
- `POST /api/cron/reminders` — Trigger upcoming ride reminders (secret-protected or authenticated sweep)

### Admin & Analytics (`/api/admin/*`, `/api/analytics/matching`)
- `GET /api/admin/overview` — Real MongoDB aggregation metrics & chart series
- `GET /api/admin/reports` & `PATCH /api/admin/reports/[id]` — Moderation actions
- `PATCH /api/admin/users/[id]` — Suspend/unsuspend/verify user
- `GET /api/admin/audit-logs` — Paginated audit logs
- `GET /api/admin/activity` — Ride & booking activity monitor
- `GET /api/analytics/matching` & `POST /api/analytics/matching/benchmark` — Exact vs AI matching comparison on seeded fixtures

---

## 4. UI Page Plan (`src/app/`)

1. `/` — Modern Landing Page (hero, two-stage matching showcase, campus hubs preview, CTA)
2. `/login` & `/register` & `/forgot-password` & `/verify-email` — Auth & student verification flows
3. `/dashboard` — Student Dashboard (verified badge, upcoming rides, pending requests, recent searches, quick actions)
4. `/rides/search` — Comprehensive Ride Discovery (Stage 1 destination disambiguation, filters, Leaflet map view, explainable match score cards, sorting, pagination, search history, recently viewed)
5. `/rides/new` — Create Ride (approved campus pickup selector, destination landmark picker, time window, fare, vehicle info)
6. `/rides/[id]` — Ride Details (map, host badge & ratings, fare split preview, seat request / waitlist action, report ride)
7. `/rides/[id]/edit` — Edit Ride (host only)
8. `/my-rides` — Host Rides & Incoming Request / Waitlist Management
9. `/my-requests` — Student Requests & Waitlist Status + Claim Released Seat
10. `/groups/[groupId]` — Confirmed Ride Group (members, fare split breakdown, coordination details, invite link generator, integrated Group Chat link/panel)
11. `/groups/[groupId]/chat` — Dedicated Real-Time Private Group Chat View
12. `/notifications` — Notification Center (filters, mark read, deep links)
13. `/profile` — Student Profile, Travel Preferences, Verification Status, Ratings & Cancellation Stats
14. `/admin` — Admin Analytics Dashboard, Moderation Reports, Landmarks CRUD, User Management, Audit Logs
15. `/analytics/matching` — Matching Analytics & Benchmark Lab (exact vs AI comparison on ambiguous/unseen/incompatible fixtures + score breakdown)

---

## 5. Phased Implementation Roadmap

- **Phase 1: Foundation, Config, Models & Auth**
  - Initialize Next.js App Router (JS, Tailwind CSS), `env.js`, `db.js`, `rateLimit.js`, all 11 Mongoose models, Zod validators, `bcryptjs` + HTTP-only cookie auth, student verification, profile & block/deactivate routes, plus Auth & Profile UI.
  - Verify build, server start, and auth integration tests.
- **Phase 2: Landmarks, Ride CRUD & Two-Stage Matching Engine**
  - Implement Landmark CRUD, `matchingEngine.js` (Stage 1 normalization/alias/fuzzy/Gemini + Stage 2 deterministic 50/30/20 ranking), Ride CRUD + cancellation notifications, Search & Discovery UI, Create/Edit/Details Ride UI, Leaflet map visualization.
  - Write & run unit tests for matching engine + fare splitting + ride integration tests.
- **Phase 3: Transactional Booking, Waitlist, Fare Splitting & Groups**
  - Implement `bookingService.js` (MongoDB transactions + atomic conditional seat updates), `waitlistService.js`, `fareService.js`, `RideGroup` management, Invite Links, My Rides / My Requests / Ride Group UI.
  - Write & run **automated concurrency test** (multiple parallel approvals/claims competing for the last seat) and booking integration tests.
- **Phase 4: Real-Time Group Chat, Notifications, Reminders & Safety**
  - Implement `realtime.js` (Socket.IO custom server + SSE fallback), Group Chat API & UI with strict membership checks, Notification Center, scheduled Ride Reminders, Ratings (post-completion only), Reports & Blocking.
  - Run chat authorization & acceptance tests.
- **Phase 5: Admin Dashboard, Matching Analytics, Seed Script & Deployment Polish**
  - Implement Admin aggregations & moderation UI, Audit Logs, Matching Analytics benchmark page, comprehensive `scripts/seed.js`, README.md, Vercel config (`vercel.json`), full test suite (unit + integration + concurrency + acceptance), and production build check.
