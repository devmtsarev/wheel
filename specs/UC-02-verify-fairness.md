---
id: UC-02
title: Verify a spin's fairness
actor: viewer
supporting: [operator]
mvp: partial
status: tested+gap
gaps: [G12, G20]
depends: [UC-01]
revisited: 2026-11-29
---
Goal: confirm the result was fixed before payment and not changed.
Trigger: viewer opens the details of a finished spin.
Pre: spin is `committed`.
Post: widget shows that all three checks pass.

MVP: the fairness endpoint only (done). The check screen in the widget (steps 1, 4, E1) is not MVP; A1 works with the endpoint alone.

## Main
1. Viewer opens spin details in the widget. [prototype: experience/shared/fairness.js]
2. Widget requests `GET /spins/{id}/fairness` (own spins only with `widget_token`; any spin of the platform with the platform key): server_seed, server_seed_hash, client_seed, nonce, content_hash, menu with ppm including the empty sector as its own interval, formula. [tested: T:75 | gap: no empty sector yet, G12]
3. Widget checks: SHA-256(server_seed) = the server_seed_hash received before payment (UC-01 step 3); HMAC gives the same number; number falls in the won item's ppm interval; content_hash matches the version's menu. [tested: T:75, fair.js verify]
4. Widget shows "verified". [prototype]

## Alternatives
- A1 (from step 1) Independent check: viewer copies the data and recomputes with any HMAC-SHA256 tool. [server: fairness response includes the formula; fair.js verify]

## Exceptions
- E1 (from step 3) A check fails: widget names the failed check and offers platform support with the spin id. [gap: check screen in the production widget, G20; not MVP]

## Acceptance
```gherkin
Feature: UC-02 Verify a spin's fairness

@UC-02 @main @tested
Scenario: Main. Fairness verifies
  Given a committed spin
  When the widget requests its fairness data
  Then SHA-256 of server_seed equals the hash returned before payment
  And the recomputed number falls in the interval of the won item

@UC-02 @A1 @server
Scenario: A1. Independent check
  Given the fairness data of a committed spin and the published formula
  When the viewer recomputes the number with any HMAC-SHA256 tool
  Then the number equals roll_ppm and falls in the interval of the won item

@UC-02 @main @gap
Scenario: Main. Empty outcome verifies
  Given a committed spin that landed on the empty sector
  When its fairness data is requested
  Then the recomputed number falls in the empty sector's interval

@UC-02 @E1 @gap
Scenario: E1. A check fails (not MVP)
  Given fairness data that does not verify
  When the widget runs the checks
  Then the widget names the failed check
  And offers to contact platform support with the spin id
```
