---
id: UC-06
title: Refund a spin
actor: platform
supporting: [viewer]
mvp: no
status: out of scope
gaps: []
questions: [Q3, Q5]
depends: [UC-01]
---
Decided 2026-11-29: the vendor is not responsible for unfulfilled prizes and never refunds a drawn spin. A refund after the draw is the platform's decision, made in its own wallet. The vendor is not told and the fee does not change (Q3, Q5 answered; G1 closed).

Rule: a drawn spin is never undone. History and fairness proof stay unchanged whatever the platform does with the viewer's tokens.

## What stays on the vendor side
- Before the draw: a `requested` spin the platform declines is cancelled (UC-01 E2) or expires after 60 s (UC-01 E3); if the platform had already charged, it refunds on its side. Nothing for the vendor to record. [tested: T:103, T:114]
- A prize the platform decides not to perform is closed as `unfulfilled` (UC-10 E1); no money moves.

## Not built
- `POST /spins/{id}/refund`, webhook `spin.refund_requested`, refund lines in reports. The prototype (`experience/shared/store.js`) has refunds; the product does not.
