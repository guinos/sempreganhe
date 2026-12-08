# Review feedback fixes — short design

## Intent

Address the valid review findings on public promotion availability, partial promotion updates, and point-redemption rejection while preserving the established 100-point balance cap. The finding that requests awards above 100 points conflicts with the explicit product rule and will be closed as not applicable; no balance or ledger may exceed 100.

## Approaches

- **Allow balances above 100:** rejected because it contradicts the roadmap and the user's product decision.
- **Keep the cap and reserve pending redemptions (selected):** a points award that would exceed 100 remains blocked by the existing rule. A pending 100-point redemption also reserves its capacity, so new awards cannot consume space needed for a possible rejection refund. Rejecting it can restore the full 100 points without overflow; confirming it consumes them.

## Design

- When the final main prize is awarded, leave the promotion active through its configured period. Later scratches can take the configured points fallback; ordinary status/date availability checks still apply.
- Validate a promotion PATCH against the effective configuration: stored fields plus supplied fields. An omitted `pointsPerParticipation` must not be treated as zero when checking a changed main-prize probability.
- Keep the existing 100-point ceiling: do not truncate or over-credit a configured promotion award. If a pending redemption reserves capacity, leave the participation awaiting confirmation with a clear conflict so it can be retried after the redemption is decided.
- Reserve the fixed 100-point redemption amount while pending. Rejection restores it; confirmation consumes it. Preserve partner scoping and the database cap.
- Do not implement balances above 100. The review finding is resolved by respecting the cap, not by removing it.

## Scope and constraints

- Add regression tests for the two promotion cases and pending-redemption reservation/refund; keep the explicit 100-point ceiling in schema and roadmap unchanged.
- Include the requested new-customer case: `clienteteste@gmail.com` has no promotion history but already has a registered points balance; verify the points dashboard still returns that balance.
- No partial/truncated awards, variable-cost rewards, overflow balance, or change to the 100-point redemption cost.
- Before implementation, confirm that the pending-redemption reservation can be enforced atomically with the existing database transaction and query patterns.
