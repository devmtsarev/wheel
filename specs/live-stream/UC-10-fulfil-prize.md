---
id: UC-10
title: Fulfil a prize
actor: model
supporting: [platform, operator, viewer]
mvp: yes
status: tested+gap
gaps: [G2, G3, G12, G20]
questions: [Q1, Q4, Q7]
depends: [UC-01, UC-12]
revisited: 2026-11-29
---
Goal: perform every won prize during the stream it was won in.
Trigger: a prize enters the model's queue.
Pre: model is live; stream state reported (UC-12).
Post: prize `done` or `unfulfilled`; queue slot free; sales resume if paused for a full queue.

Rule: a drawn spin is never undone. The vendor is not responsible for unfulfilled prizes and never refunds (Q7: the platform is liable to the viewer). Problems after the draw become a prize status only; money is the platform's business.

```mermaid
stateDiagram-v2
  [*] --> pending: spin committed, non-empty outcome
  pending --> done: POST /queue/{id}/complete
  pending --> unfulfilled: platform closes it (E1) or offline past grace (E2)
```
`done` and `unfulfilled` are final. Only `pending` and `done` exist today.

## Main
1. Prize joins the queue in order; `spin.result` appears in the stream chat. An empty-sector outcome is not a prize and never enters the queue. [tested: T:48 | gap: no empty sector yet, G12]
2. Platform shows the queue to the model on its stream screen from `GET /models/{id}/queue`. [server; the screen is the platform's]
3. Model performs the prize on stream. [outside the system]
4. Platform marks it done: `POST /queue/{id}/complete`; slot freed; audit `queue.done`. Who presses the button on the platform side is the platform's choice (Q1). [tested: T:150]
5. Every status change sends webhook `prize.updated` {queue_item_id, spin_id, status, reason?} to the platform and WS `prize.updated` to the winner's widget: "performed" or "not performed, contact platform support". [gap: G2; widget screen, G20]

## Alternatives
- A1 (from step 3) Out of order: any queued item can be marked done. [server]
- A2 (from E2) Stream back within the grace period: platform sends `live: true`; pending prizes stay `pending`, the queue continues, sales reopen under UC-12 rules. [gap: G3]

## Exceptions
- E1 (from step 3) Model won't perform (viewer left, abusive, item removed): platform calls `POST /queue/{id}/unfulfilled` {reason}; slot freed; no money moves; any refund is the platform's own. [gap: G2]
- E2 (from step 3) Stream offline: on `live: false` sales stop at once (`model_offline`); pending prizes stay `pending` for a grace period (platform setting, placeholder 10 min; no deferral beyond it, Q4). If the stream is still offline when the grace period ends, every `pending` prize becomes `unfulfilled` and the queue starts empty next stream. Today prizes stay `pending` forever and occupy the queue. [gap: G3]
- E3 (from step 4) Already final: `complete` or `unfulfilled` on a `done`/`unfulfilled` prize → 409, status unchanged. Repeating the same call is idempotent (200, same status). [gap: G2]
- E4 (from step 4) Viewer disputes "done": platform's business (UC-07, not MVP).

Admission (UC-12) prevents E2 at the planned end only if `ends_at` and `duration_s` are given.

## Acceptance
```gherkin
Feature: UC-10 Fulfil a prize

@UC-10 @main @tested
Scenario: Main. Fulfilling frees the queue
  Given the queue limit is 5 and the queue is full
  When the platform marks one prize done
  Then the queue has 4 prizes
  And new spins are accepted again

@UC-10 @main @gap
Scenario: Main. Empty outcome takes no queue slot
  Given a wheel with an empty sector
  When a committed spin lands on the empty sector
  Then the queue length is unchanged

@UC-10 @main @gap
Scenario: Main. Winner is told the prize was performed
  When the platform marks a prize done
  Then the platform receives webhook prize.updated with status done
  And the winner's widget receives prize.updated with status done

@UC-10 @A1 @server
Scenario: A1. Out of order
  Given prizes P1 and P2 are pending in that order
  When the platform marks P2 done
  Then P2 is done and P1 stays pending

@UC-10 @A2 @gap
Scenario: A2. Stream back within the grace period
  Given two prizes are pending and the grace period is 10 minutes
  When the platform reports live = false
  And after 40 seconds reports live = true
  Then both prizes are still pending

@UC-10 @E1 @gap
Scenario: E1. Model won't perform
  Given a pending prize
  When the platform closes it as unfulfilled with reason "viewer left"
  Then the prize becomes unfulfilled
  And the queue slot is free
  And the recorded paid amount of the spin is unchanged

@UC-10 @E2 @gap
Scenario: E2. Stream stays offline past the grace period
  Given two prizes are pending and the grace period is 10 minutes
  When the platform reports live = false
  And 10 minutes pass without live = true
  Then both prizes become unfulfilled
  And the queue is empty
  And the platform receives prize.updated for both prizes

@UC-10 @E3 @gap
Scenario: E3. Final status cannot change
  Given a prize marked done
  When the platform closes it as unfulfilled
  Then the server answers 409 and the prize stays done
```
