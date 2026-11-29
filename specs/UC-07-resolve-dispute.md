---
id: UC-07
title: Resolve a viewer dispute
actor: operator
supporting: [viewer, vendor]
mvp: no
status: tested+gap
gaps: [G2, G4, G5]
questions: [Q7]
depends: [UC-02, UC-10]
---
Goal: close a complaint with evidence and a recorded decision.
Trigger: viewer complains to platform support.
Pre: viewer id known.
Post: viewer gets an answer backed by data; decision in the audit log, visible to the vendor.

Not MVP. Disputes and refunds are the platform's business (Q7: the platform is liable to the viewer); the vendor supplies fairness data (UC-02) and prize status (UC-10). Support works in the platform's tools; the Control Panel (G5) comes later.

## Main ("the draw was unfair")
1. Operator finds the spin: `GET /spins?viewer_id=`. [server; no pagination]
2. Operator opens fairness data, runs the three checks (UC-02). [tested: T:75]
3. Operator sends the proof to the viewer. [prototype: proof screen]
4. Decision written to the audit log with operator id and reason. [gap: audit in memory, not readable via API; G4]

## Alternatives
- A1 (from step 2) "Prize not performed": check queue status and `done_at`; if `unfulfilled`, any refund is the platform's own (UC-06). [server: status | gap: unfulfilled, G2]
- A2 (from step 2) "Charged but no spin": spin is `cancelled` or `expired`, so the vendor recorded no payment; the platform refunds what it charged on its side. [tested: T:103, T:114]

## Exceptions
- E1 (from step 2) A fairness check fails: escalate to the vendor with spin id; the platform decides on the viewer's tokens. [gap: process with the platform; audit G4]

## Acceptance
```gherkin
Feature: UC-07 Resolve a viewer dispute

@UC-07 @main @tested
Scenario: Main. Fairness complaint answered with proof
  Given a committed spin
  When support opens its fairness data
  Then all three checks pass and the proof can be sent to the viewer

@UC-07 @A1 @gap
Scenario: A1. Prize not performed
  Given a prize closed as unfulfilled after the stream ended
  When support looks up the viewer's spin
  Then the prize status is unfulfilled with the time and reason it was closed

@UC-07 @A2 @tested
Scenario: A2. Charged but no spin
  Given a spin the platform cancelled or that expired
  When support looks it up
  Then the spin has no result and no recorded paid amount

@UC-07 @E1 @gap
Scenario: E1. A fairness check fails
  Given fairness data that does not verify
  When support escalates the spin id to the vendor
  Then the vendor investigates with the spin's fairness data
  And any refund to the viewer is the platform's decision
```
