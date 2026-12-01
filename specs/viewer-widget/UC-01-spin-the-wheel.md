---
id: UC-01
title: Spin the wheel
actor: viewer
supporting: [platform, vendor]
mvp: yes
status: tested+gap
gaps: [G9, G17, G18, G19, G20]
depends: [UC-11, UC-12]
revisited: 2026-11-29
---
Goal: pay for one spin and receive a fairly drawn prize.
Trigger: viewer presses "Spin" in the widget.
Pre: model is live; wheel version active; the model is not in the A/B control arm (UC-13); widget holds a valid `widget_token`.
Post: platform charged once, by its own rules; prize in the model's queue (UC-10); result verifiable (UC-02).

Rule: the vendor never sees the viewer's balance, limits or promotions and never asks for money. It checks model capacity, locks the price, notifies the platform and waits for the platform to confirm the amount it charged.

```mermaid
stateDiagram-v2
  [*] --> requested: POST /spins (capacity ok, price locked, seed hash)
  requested --> committed: platform commit {paid_amount}
  requested --> cancelled: platform cancel {message}
  requested --> expired: no commit in 60 s
  committed --> [*]: draw, prize queued, spin.result
```

The same flow by party. Step numbers match Main; the shaded block is the only money step, and it happens inside the platform.

```mermaid
sequenceDiagram
  actor V as Viewer
  participant W as Widget
  participant S as Vendor server
  participant P as Platform
  P->>W: 1. widget_token (model_id, viewer_id)
  W->>S: GET /wheels/{id}/public
  S-->>W: prizes, chances, price
  V->>W: 2. Spin
  W->>S: POST /spins (shown_price, Idempotency-Key)
  S->>S: 3. admission, lock price, seed hash
  S-->>W: requested + seed hash: "waiting for payment"
  S->>P: 4. webhook spin.requested (no wait)
  S--)W: WS spin.created to every viewer of the stream
  alt platform charges
    rect rgba(240, 160, 80, 0.18)
      P->>P: 5. own rules, charge own wallet
      P->>S: POST /spins/{id}/commit {paid_amount}
    end
    S->>S: 6. draw once, record paid amount, queue prize
    S->>P: webhook spin.result
    S--)W: 7. WS spin.result, seed revealed
    W->>V: result
  else platform declines (E2)
    P->>S: POST /spins/{id}/cancel {message}
    S--)W: WS spin.cancelled: platform's message shown
  else no commit within 60 s (E3)
    S->>P: webhook spin.expired
  end
```

## Main
1. Platform issues `widget_token` (JWT ≤15 min: `model_id`, `viewer_id`, optional `display_name`). Widget shows the wheel: prizes, chances, spin price, and whether spins are available now. [tested: GET /wheels/{id}/public, T:170 | gap: token carries `wheel_id`, G17; no production widget, G20]
2. Viewer presses "Spin"; widget sends the spin request with its viewer token, `shown_price` (required) and an idempotency key. [tested: POST /spins, T:48, T:170; spin-intent.test.js]
3. Vendor checks the model is live and can take one more prize, and that the price has not changed; locks the price, commits to a draw seed and returns its hash; widget shows "waiting for payment". [tested: admission.js, T:48 | gap: `live` not checked, G18]
4. Vendor notifies the platform: viewer X requested a spin at price P. It does not wait for an answer. Every stream viewer sees that the winner's `display_name` (or "a viewer") is spinning; never the internal `viewer_id`. [tested: webhook spin.requested, T:48 | gap: WS spin.created carries viewer_id, G19]
5. Platform applies its rules (balance, limits, promotions), charges its wallet and confirms with the amount actually paid. [tested: POST /spins/{id}/commit {paid_amount}, T:48]
6. Vendor draws once, records the paid amount, puts the prize in the model's queue (an empty-sector outcome takes no slot, UC-10) and reports the result to the platform. [tested: fair.js, T:48, T:75]
7. Widget shows the result. [server: WS spin.result | gap: no production widget, G20]

## Alternatives
- A1 (from step 3) Price changed since it was shown: 409 `price_changed` with the new price; widget asks the viewer to confirm; continue at step 2. In MVP the price changes only when the platform republishes the wheel (dynamic price is off). "Honoured N s after display" waits for dynamic price (G9). [tested: T:170]
- A2 (from step 5) Platform charges less (discount, free spin): confirms with the lower amount, 0 included; vendor records it without checks. [tested: T:123]
- A3 (from step 7) Viewer's connection drops: on reconnect the widget fetches the spin and shows the result. [server: GET /spins/{id}]
- A4 (from step 2) Repeated click: one spin. The player holds one optional follow-up for explicit confirmation. A lost reply is resolved by looking up the original request key. [tested: spin-player.test.js, spin-intent.test.js]

## Exceptions
- E1 (from step 3) Model cannot take another prize (offline, queue full, stream ending, wheel off): 409 with reason `model_offline` | `queue_full` | `stream_ending` | `wheel_inactive`; no spin; widget shows "wheel paused". [tested: T:136, T:159 | gap: model_offline, G18]
- E2 (from step 5) Platform declines, for any reason: it cancels the spin with a message; the widget shows that message as is. Nothing is drawn. [tested: T:103 | server: WS spin.cancelled]
- E3 (from step 5) Platform does not confirm within 60 s: spin expires, platform receives `spin.expired`; a late confirm gets 409 `spin_expired`. If the platform had already charged, it refunds on its side. [tested: T:114]

## Acceptance
```gherkin
Feature: UC-01 Spin the wheel

@UC-01 @main @tested
Scenario: Main. Spin and receive a prize
  Given the model is live and the wheel is active
  When the viewer presses "Spin"
  Then the platform is notified with the locked price and the seed hash
  When the platform confirms with paid amount 50
  Then the server draws exactly one result
  And the spin records paid amount 50
  And the prize enters the model's queue
  And the widget shows the result

@UC-01 @main @gap
Scenario: Main. Shown price is required
  When the widget sends a spin request without shown_price
  Then the server answers 422 and no spin is created

@UC-01 @main @gap
Scenario: Main. Other viewers see the display name only
  Given viewer "v-1" has display_name "Alex" in the widget_token
  When "v-1" presses "Spin"
  Then every stream viewer receives spin.created with "Alex"
  And the event contains no viewer_id

@UC-01 @A1 @tested
Scenario: A1. Price changed since it was shown
  Given the widget shows price 50 and the price is now 55
  When the viewer presses "Spin"
  Then no spin is created
  And the widget shows 55 and asks for confirmation

@UC-01 @A2 @tested
Scenario: A2. Platform charges less
  Given a requested spin at price 50
  When the platform confirms with paid amount 0
  Then the spin is drawn
  And the recorded paid amount is 0

@UC-01 @A3 @server
Scenario: A3. Connection drops after payment
  Given the platform confirmed the spin and the viewer lost connection
  When the widget reconnects
  Then the widget shows the result of that spin

@UC-01 @A4 @gap
Scenario: A4. Repeated click
  Given the widget sent the same spin request twice with the same key
  Then one spin exists
  And the platform is notified once

@UC-01 @E1 @tested
Scenario: E1. Model cannot take another prize
  Given the model's queue is full
  When the viewer presses "Spin"
  Then no spin is created
  And the widget shows "wheel paused"

@UC-01 @E1 @gap
Scenario: E1. Model offline
  Given the platform has reported live = false
  When the viewer presses "Spin"
  Then the answer is 409 with reason model_offline
  And no spin is created

@UC-01 @E2 @tested
Scenario: E2. Platform declines
  Given a requested spin
  When the platform cancels it with message "Not enough tokens"
  Then no result is drawn
  And the widget shows "Not enough tokens"

@UC-01 @E3 @tested
Scenario: E3. Platform does not confirm in time
  Given a requested spin whose confirmation deadline has passed
  When the platform confirms it
  Then the answer is 409 spin_expired
  And nothing is drawn
  And the platform has received spin.expired
```
