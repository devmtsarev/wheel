---
id: UC-14
title: Settle the vendor fee
actor: vendor
supporting: [platform]
mvp: yes
status: gap
gaps: [G4]
questions: [Q5, Q6]
depends: [UC-01]
revisited: 2026-11-29
---
Goal: invoice a fee both sides agree on.
Trigger: end of the month.
Pre: payment scheme agreed: revenue share (decided 2026-11-29).
Post: both ledgers match spin by spin; invoice = f × Σ `paid_amount` of committed spins, converted at the contract token rate.

Fee base: every committed spin at the `paid_amount` the platform reported at commit, 0 included (Q5). A refund the platform makes after the draw does not change the fee and is not reported to the vendor. Control-arm models (UC-13) have no spins and no fee.

Mirror financial ledger: the vendor's per-spin record of price, `paid_amount` reported by the platform, version, experiment arm, and requested/committed/cancelled/expired events with their time. Persistent. Not a copy of the viewer's balance; the platform wallet is the source of truth for money.

## Main
1. Vendor exports the month from the mirror ledger: `GET /reports/settlement?from&to`. [gap: no persistence, no export; G4]
2. Platform exports the spin payments it confirmed for the same month. [gap: no agreed format, contract; G4]
3. Vendor matches by `spin_id` with a script. [gap: G4]
4. Invoice f × Σ `paid_amount` of matched spins (f = 5%, provisional), converted at the contract token rate. [spec: docs/model.md]

## Exceptions
- E1 (from step 3) Mismatch (a bug on either side): the platform's wallet decides the fee; the spin goes on a monthly review list to fix the cause; the invoice does not wait (Q6). [gap: G4]
- E2 (from step 3) Platform charged for a spin that expired or was cancelled: the vendor recorded no payment, so no fee; refunding the viewer is the platform's to do. [gap: G4]
- E3 (from step 1) Server restart: ledger and webhook retries survive in persistent storage. [gap: G4]

## Acceptance
```gherkin
Feature: UC-14 Settle the vendor fee

@UC-14 @main @gap
Scenario: Main. Month settles
  Given 1000 committed spins in the month with paid amounts reported at commit
  And the platform refunded 10 of them in its own wallet
  When both ledgers are matched by spin_id
  Then every spin matches
  And the invoice equals f times the sum of paid amount of all 1000 spins

@UC-14 @E1 @gap
Scenario: E1. Mismatch goes to review, wallet decides
  Given the vendor ledger has 1000 committed spins
  And the platform reports payments for 999 of them
  When the month is settled
  Then the invoice covers the 999 paid spins
  And the remaining spin is on the review list

@UC-14 @E2 @gap
Scenario: E2. Expired spin with a charge on the platform side
  Given a spin expired without confirmation
  And the platform's export shows a charge for it
  When the ledgers are matched
  Then the spin adds nothing to the fee
  And it is flagged for the platform to refund

@UC-14 @E3 @gap
Scenario: E3. Ledger survives a restart
  Given 10 committed spins and a webhook being retried
  When the server restarts
  Then the 10 spins are in the settlement export
  And the retry continues
```
