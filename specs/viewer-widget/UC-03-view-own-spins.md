---
id: UC-03
title: View own spins and prizes
actor: viewer
supporting: [platform]
mvp: no
status: gap
gaps: [G8]
depends: [UC-01, UC-10]
---
Goal: see past spins and whether each prize was fulfilled.
Trigger: viewer opens the history tab.
Pre: widget holds a valid `widget_token`.
Post: paged list of the viewer's spins with spin status and prize status.

Not MVP.

## Main
1. Viewer opens history in the widget. [prototype: last 5 spins, "queued/done/refunded"]
2. Widget requests the viewer's own spins with `widget_token`, paged. [gap: `GET /spins` needs the platform key; `next_cursor` always null; G8]
3. Each row shows the spin status (requested = waiting for payment | committed | cancelled with the platform's message | expired = payment not confirmed), the paid amount, the prize status (pending|done|unfulfilled). Refunds are the platform's and not shown here. [gap: API exposes spin status, paid amount and cancel message, not prize status; G8]

## Exceptions
- E1 (from step 2) Token expired: widget gets a new `widget_token` from the platform and retries. [spec | gap: G8]

## Acceptance
```gherkin
Feature: UC-03 View own spins and prizes

@UC-03 @main @gap
Scenario: Main. Own history with spin and prize status
  Given the viewer has a fulfilled spin, an unfulfilled spin and a spin cancelled with message "Not enough tokens"
  And another viewer has spins on the same wheel
  When the viewer opens history
  Then exactly the viewer's three spins are shown, newest first
  And the unfulfilled row shows "not performed"
  And the cancelled row shows "Not enough tokens" and no prize

@UC-03 @E1 @gap
Scenario: E1. Token expired
  Given the widget's viewer token has expired
  When the widget requests history
  Then it gets a new token from the platform and retries once
```
