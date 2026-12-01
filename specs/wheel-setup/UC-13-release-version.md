---
id: UC-13
title: Release a new wheel version and run an A/B test
actor: vendor
supporting: [operator, platform]
mvp: yes
status: tested+gap
gaps: [G10, G17, G20, G21]
questions: [Q8]
depends: [UC-04]
revisited: 2026-11-29
---
Goal: change pricing or the wheel without breaking drawn spins, and compare wheel parameters against each other and against no wheel.
Trigger: change in `calc/model.js`; start of the pilot.
Pre: model tests pass.
Post: new versions active; old spins keep their version, proof and paid amount; during an experiment every spin records its arm.

## Main (release)
1. Change the formula in `calc/model.js` and the test with document numbers; rebuild calculator; update docs. [tested: calc/model.test.js, server tests in CI]
2. Deploy the server; platform republishes wheels (UC-04), each gets a new `content_hash`. [tested: T:25]
3. Old spins keep their `content_hash`; fairness checks use original data. [server: Spin.content_hash]

## Alternatives
- A1 (from step 2) A/B experiment (MVP). Purpose: demand vs wheel parameters (A vs B) and cannibalisation (wheel vs control), per `docs/model.md` "Что должен измерить пилот". [gap: G10]
  1. Vendor creates an experiment for the platform: period (2–4 weeks), salt, arms with shares: A {k, z}, B {k, z}, control (no wheel). Arm parameters are the vendor's starting sets; the platform agrees to the k values (Q8).
  2. Each model is assigned to an arm by hash(salt, `model_id`) and stays there for the whole period. Everyone in a room sees the same wheel: no personalisation, nothing different in the shared chat. Not per viewer and not per day. Dynamic price stays off so each arm keeps its price (G21).
  3. A and B models: the server builds the wheel from the model's menu (UC-04) with the arm's k and z. Control models: no wheel; the public wheel endpoint says so and the widget hides itself (G20); spin requests are refused with `wheel_inactive`. The server finds the arm from the `model_id` in the `widget_token` (G17).
  4. Every spin records `experiment_id` and `arm`.
  5. Platform reads each model's arm (`GET /experiments/{id}` lists `model_id → arm`) and exports viewer spending on the menu per model and day for the period.
  6. After the period the experiment ends; models return to their own UC-04 settings.

Risk: models differ a lot in income, so a room-vs-room comparison is noisy (`docs/model.md`). Keep the period at least 4 weeks and enough models per arm.

## Acceptance
```gherkin
Feature: UC-13 Release a new wheel version and run an A/B test

@UC-13 @main @server
Scenario: Main. Old spins keep their version
  Given a committed spin on version A
  When version B becomes active
  Then the spin's fairness data still verifies against version A

@UC-13 @A1 @gap
Scenario: A1. Stable arm per model
  Given an experiment with arms A, B and control for two weeks
  When model "model-1" streams on five different days
  Then "model-1" is in the same arm every day
  And every viewer of "model-1" sees the same wheel

@UC-13 @A1 @gap
Scenario: A1. Control model shows no wheel
  Given model "model-2" is in the control arm
  When a viewer opens the stream
  Then the widget shows no wheel
  And a spin request is refused with wheel_inactive

@UC-13 @A1 @gap
Scenario: A1. Arm parameters applied to the model's menu
  Given arm A has k = 1.1 and arm B has k = 1.3
  And models "model-1" in A and "model-3" in B have the same menu
  Then the spin price of "model-3" is higher than that of "model-1"
  And every spin records its experiment and arm
```
