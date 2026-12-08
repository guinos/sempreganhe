# Review Feedback Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the valid review findings while keeping every customer point balance and ledger balance at or below 100.

**Architecture:** Keep promotion availability in the existing domain predicate, move PATCH cross-field validation to the service where stored values are available, and serialize point awards/redemptions through the existing transaction and balance row. Credit only available capacity, persist the actual awarded points, and count pending redemptions as reserved capacity.

**Tech Stack:** TypeScript, Next.js App Router, Drizzle ORM, PostgreSQL, Vitest, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-08-review-feedback-fixes-design.md`

## Global Constraints

- The balance and ledger balance remain between 0 and 100.
- Every administrative data operation remains scoped by the session `partnerId`.
- Keep the fixed redemption cost at 100; do not create overflow points.
- Use pnpm and follow the repository's existing Drizzle transaction/query patterns.

## Review Focus

- Last main prize reaches its cap: subsequent valid scratches use points fallback through the promotion's configured end date.
- PATCH omits `pointsPerParticipation`: validate using the stored value; invalid effective configurations return a client error.
- Award crosses the balance cap: preserve the existing rule; do not over-credit or silently truncate the configured reward.
- A pending redemption reserves the balance capacity: do not close the participation; return a clear conflict that can be retried after the redemption is decided.
- Pending redemption is rejected or confirmed: rejection restores the full 100 within the cap; confirmation consumes the reservation and permits new earning.

---

### Task 1: Keep capped promotions available for points fallback

**Files:**
- Modify: `src/lib/public-promotions.ts`
- Test: `src/lib/public-promotions.test.ts`

**Interfaces:**
- `scratchPromotion(promotion: Promotion, scrapedAt?: Date): Promise<Participation>` stays unchanged.

- [x] **Step 1: Write failing tests**
  - Test that an active promotion with `mainPrizeRedemptions === mainPrizeMaxRedemptions` and positive `pointsPerParticipation` creates a points participation even when `mainPrizeProbability` is 100.
  - Assert the points amount and description are persisted and the promotion status is not changed to `ended`.
  - Test that a promotion unavailable by status/date still rejects the scratch.
- [x] **Step 2: Run the tests and verify the cap case fails for the current behavior**

Run: `pnpm vitest run src/lib/public-promotions.test.ts`
Expected: the cap/fallback regression fails because the current final-prize update ends the promotion.

- [x] **Step 3: Implement the minimal fallback behavior**
  - Do not set promotion status to `ended` when the main-prize redemption count reaches its maximum; leave the configured probability logic to award points after capacity is exhausted.
- [x] **Step 4: Run the tests and verify they pass**

Run: `pnpm vitest run src/lib/public-promotions.test.ts`
Expected: all tests in the file pass.

---

### Task 2: Validate partial promotion updates against stored configuration

**Files:**
- Modify: `src/lib/promotions.ts`
- Test: `src/lib/promotions.test.ts`
- Existing caller: `src/app/api/admin/promotions/[id]/route.ts`

**Interfaces:**
- Keep `promotionUpdateSchema` for request-shape validation.
- Keep `updatePromotion(partnerId: string, id: string, input: PromotionUpdateInput): Promise<Promotion>`; enforce effective cross-field rules in this service.

- [x] **Step 1: Write failing tests**
  - Test that changing only `mainPrizeProbability` to below 100 is accepted when the stored promotion already has positive `pointsPerParticipation`.
  - Test that the same change is rejected when the stored promotion has zero points.
  - Test that loading the current promotion remains partner-scoped and a missing/out-of-partner promotion still returns `PromotionNotFoundError`.
- [x] **Step 2: Run the tests and verify they fail for the current schema rule**

Run: `pnpm vitest run src/lib/promotions.test.ts`
Expected: the valid partial update is rejected because omitted points are treated as zero.

- [x] **Step 3: Implement effective-state validation**
  - Remove only the cross-field refine from request-shape parsing.
  - Read the existing row by both promotion ID and partner ID, merge submitted values with it, and validate effective prize probability/points before updating.
  - Preserve current date-pair validation, conflict mapping, and error semantics.
- [x] **Step 4: Run the tests and verify they pass**

Run: `pnpm vitest run src/lib/promotions.test.ts src/app/api/admin/promotions/[id]/route.test.ts`
Expected: service and route tests pass, including partner scoping.

---

### Task 3: Preserve the 100-point cap across awards and redemption decisions

**Files:**
- Modify: `src/lib/participations.ts`
- Modify: `src/lib/point-redemptions.ts`
- Modify: `src/lib/customer-points.ts`
- Modify: the relevant customer/admin copy in `src/app/(admin)/admin/participations-panel.tsx` and `src/app/customer/page.tsx` only if needed to expose the effective award/conflict clearly.
- Test: `src/lib/participations.test.ts`
- Test: create/extend `src/lib/point-redemptions.test.ts`
- Test: create `src/lib/customer-dashboard.test.ts`
- Modify: `src/db/schema/index.ts` only if query changes require importing existing schema fields; do not relax cap checks.

**Interfaces:**
- Keep `updateParticipationStatus(partnerId, participationId, action)` and `updatePointRedemption(partnerId, id, action, userId)` signatures unless the tests reveal a necessary typed conflict.
- Keep the existing 0–100 database checks and fixed 100-point reward cost.

- [x] **Step 1: Write failing tests**
  - For an award crossing the cap (for example 90 + 20), verify no over-credit occurs and the participation remains retryable.
  - For a balance already at 100, verify no points are credited and the participation remains retryable.
  - For a pending 100-point redemption, verify its reserved capacity prevents a new award from using the space needed for a refund.
  - For a rejected pending redemption after the reservation, verify the full refund restores balance 100 and adds a ledger entry with `balanceAfter` 100.
  - For a confirmed redemption, verify the reservation is released and a later award can use capacity again.
  - For a newly registered account `clienteteste@gmail.com` with no promotion history but a pre-existing partner points balance, verify the dashboard's history remains empty and `getCustomerPointsDashboard(accountId)` returns that balance.
- [x] **Step 2: Run the tests and verify the new cases fail**

Run: `pnpm vitest run src/lib/participations.test.ts src/lib/point-redemptions.test.ts`
Expected: current behavior either exceeds the balance invariant on refund or rejects awards without handling reserved capacity.

- [x] **Step 3: Implement capped award and redemption reservation behavior**
  - Serialize capacity changes using the customer's balance row within the transaction; ensure the redemption request path and award path use compatible locking/order.
  - Calculate capacity as `100 - availablePoints - pointsReservedByPendingRedemptions`.
  - Keep the existing over-cap award rejection; improve the conflict copy only to accurately explain the 100-point ceiling and pending reservation.
  - If a pending redemption reserves capacity, throw a clear conflict before committing the participation status change.
  - On redemption rejection, restore the fixed reserved 100 points without allowing a balance above 100; retain tenant scoping and the current transactional rollback behavior.
- [x] **Step 4: Run the tests and verify they pass**

Run: `pnpm vitest run src/lib/participations.test.ts src/lib/point-redemptions.test.ts src/lib/customer-dashboard.test.ts`
Expected: point-award and redemption tests pass with no balance/ledger above 100.

---

### Task 4: Integrate, verify, and update the existing review thread

**Files:**
- Review: `docs/roadmap.md` (should remain explicit that 100 is the maximum)
- Review: all source/test diffs from Tasks 1–3

- [x] **Step 1: Run focused regressions together**

Run: `pnpm vitest run src/lib/public-promotions.test.ts src/lib/promotions.test.ts src/lib/participations.test.ts src/lib/point-redemptions.test.ts src/lib/customer-dashboard.test.ts src/app/api/admin/promotions/[id]/route.test.ts`
Expected: all focused suites pass.

- [x] **Step 2: Run repository verification**

Run: `pnpm check`
Expected: exits 0. If Next.js SecurityFatalError blocks the build, report the precise block; do not bypass or upgrade Next.js as part of this feedback scope.

- [x] **Step 3: Review scope and push to the existing PR branch**
  - Confirm no unrelated files (including `.vitest/`) are staged.
  - Commit the implementation with the repository's conventional style and push `staging` to update the existing release PR.
  - Reply to and resolve all four feedback comments; explain that the above-100 recommendation is incompatible with the cap and that reservation prevents a pending rejection refund from exceeding it.


