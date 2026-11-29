---
id: UC-12
title: Run a live stream
actor: platform
supporting: [vendor, model]
mvp: yes
status: tested+gap
gaps: [G3, G16, G18, G21]
depends: [UC-04]
revisited: 2026-11-29
---
Goal: sell spins only while the model is live and can still fulfil them.
Trigger: model goes live.
Pre: the model's wheel is active.
Post: no spin sold while the model is offline; with a known end time, every prize sold fits into the stream's remaining time.

## Main
1. Platform sends `PUT /models/{id}/stream` {live: true, ends_at?, queue_limit=5, buffer_s=60}. `ends_at` is optional. [tested: T:159]
2. Spin admitted only if live, queue (including spins awaiting payment) < queue_limit and, when `ends_at` is known, time left ≥ queued durations + longest prize + buffer_s. Without `ends_at` only the queue limit applies. [tested: T:136, T:159 | gap: `live` not checked, G18; `requested` spins not counted, G16]
3. Near the planned end sales stop with `stream_ending`. [tested: T:159]
4. At the end the platform sends `live: false`; sales stop with `model_offline`; pending prizes → `unfulfilled` after the grace period (UC-10 E2). [server: PUT /models/{id}/stream | gap: G3, G18]

Dynamic pricing is off in MVP: A/B arms differ in price, and a price moving on its own would blur the comparison. The code stays; the server ignores `dynamic_price.enabled` until after the pilot. [server: admission.js dynamicPrice; off by default | gap: can be enabled today, G21]

## Alternatives
- A1 (from step 3) Stream extended: platform sends a later `ends_at`; admission opens again. [server: PUT /models/{id}/stream]
- A2 (from step 1) No `ends_at`: the stream may end at any moment; prizes still pending after `live: false` and the grace period close as `unfulfilled`. The platform accepts this risk by not sending `ends_at`. [server]

## Exceptions
- E1 (any step) Model offline (never went live, or `live: false`): 409 {reason: `model_offline`}; widget shows "wheel available during the stream"; nothing requested. [gap: G18]
- E2 (any step) Stream ends early: same as step 4. [gap: G3]
- E3 (from step 2) Several spins await payment at once: admission counts only prizes already in the queue, not spins still `requested`, and confirmation does not re-check capacity. All of them can be confirmed and overfill the queue or the remaining time. [gap: G16]

## Acceptance
```gherkin
Feature: UC-12 Run a live stream

@UC-12 @main @tested
Scenario: Main. Sales stop before the planned end
  Given the stream ends in 5 minutes
  And the queue holds 3 minutes of prizes, the longest prize takes 2 minutes and the buffer is 1 minute
  When a viewer presses "Spin"
  Then the spin is refused with stream_ending

@UC-12 @main @gap
Scenario: Main. Dynamic pricing ignored in MVP
  Given a wheel saved with dynamic_price enabled
  When the queue fills to 80%
  Then the price does not change

@UC-12 @A1 @server
Scenario: A1. Stream extended
  Given sales stopped with stream_ending
  When the platform sends a planned end one hour later
  Then spins are accepted again

@UC-12 @A2 @server
Scenario: A2. Live without a planned end
  Given the stream is live without ends_at and the queue holds 2 of 5 prizes
  When a viewer presses "Spin"
  Then the spin is accepted

@UC-12 @E1 @gap
Scenario: E1. No spins while the model is offline
  Given the platform has reported live = false for model "model-1"
  When a viewer presses "Spin"
  Then the spin is refused with 409 and reason "model_offline"

@UC-12 @E2 @gap
Scenario: E2. Stream ends early
  Given two prizes are pending
  When the platform reports the stream as ended before the planned end
  Then new spins are refused with model_offline
  And the pending prizes follow UC-10 E2

@UC-12 @E3 @gap
Scenario: E3. Spins awaiting payment count towards capacity
  Given the queue limit is 5, 4 prizes are queued and 1 spin is requested
  When another viewer presses "Spin"
  Then the spin is refused with queue_full
```
