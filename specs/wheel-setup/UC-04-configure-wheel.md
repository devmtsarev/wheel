---
id: UC-04
title: Configure a model's wheel
actor: operator
supporting: [platform, vendor]
mvp: yes
status: tested+gap
gaps: [G5, G12]
questions: [Q2, Q8]
depends: [UC-11]
revisited: 2026-11-29
---
Goal: publish a valid, priced wheel for one `model_id`.
Trigger: a new model joins, or the model's menu changes.
Pre: platform connected (UC-11).
Post: new active version with its own `content_hash`; previous version `retired`.

MVP: API only. The platform backend calls `POST /wheels` from its own config file or admin tool. Control Panel is not MVP (G5), so the config-file-vs-panel question is moot (Q2).

## Main
1. Platform backend selects the model by `model_id`. [tested: T:25]
2. Platform sends menu items: name, menu price (tokens), `duration_s` (required), optional role (consolation|regular|jackpot). [spec: MenuItem | gap: `weight` required, `duration_s` defaults to 60; G12]
3. Platform sends markup k > 1 and, optionally, empty-sector share z > 0; without z the platform default applies. No manual weights: the server derives chances from prices (`suggestChances`) and sets price = round(k × EV). [gap: API needs `weight`, `price_k` ≤ 1, no z; `calc/model.js` LIMITS has `kMax: 1`, `emptyMax: 0`; G12]
4. Optional preview before saving: `POST /pricing/quote` with the same body returns price, chances, win chance and validator result. [server: POST /pricing/quote]
5. `POST /wheels` {compliance_ack}; server validates, sets `content_hash`, activates, retires previous. [tested: T:25, T:35]
6. Next spin uses the new version; drawn spins keep theirs. [server: Spin.content_hash]

Price parameters μ, δ, α, N come from platform settings, not per wheel. Upper limit for k: open (Q8).

## Alternatives
- A1 (from step 5) Change during a live stream: new version active at once; drawn prizes stay queued. A spin still `requested` on the old version is drawn on the old version at commit. [server; requested case untested]

## Exceptions
- E1 (from step 5) Validator rejects: 422 with `violations[].rule` (ppm_sum|consolation|jackpot|cv|price|menu_mismatch); nothing created; platform corrects. [tested: T:35]
- E2 (from step 2) Item without `duration_s`: 422, nothing created. [gap: G12]
- E3 (from step 3) k ≤ 1 or z ≤ 0: 422, nothing created (product decisions k > 1, z > 0). [gap: G12]

## Acceptance
```gherkin
Feature: UC-04 Configure a model's wheel

@UC-04 @main @gap
Scenario: Main. Chances derived from prices with markup above 1
  Given a menu of eight items with prices and durations and no weights
  And markup k = 1.2 and empty-sector share z = 0.2
  When the platform saves the wheel
  Then every item and the empty sector have a chance in ppm summing to 1000000
  And the empty sector has 200000 ppm
  And the spin price equals round(1.2 × expected prize value)
  And the previous version becomes retired

@UC-04 @main @gap
Scenario: Main. Platform default empty sector
  Given the platform default z is 0.2
  When the platform saves a wheel without z
  Then the empty sector has 200000 ppm

@UC-04 @A1 @server
Scenario: A1. Requested spin keeps its version
  Given a spin requested on version A
  When version B becomes active and the platform commits the spin
  Then the spin is drawn on version A
  And the next spin uses version B

@UC-04 @E1 @tested
Scenario: E1. Validator rejects a wheel
  Given a menu whose jackpot chance is 6%
  When the wheel is saved
  Then the server answers 422 with "jackpot" among the violated rules
  And no version is created

@UC-04 @E2 @gap
Scenario: E2. Duration is required
  Given a menu item without duration_s
  When the platform saves the wheel
  Then the server answers 422 and no version is created

@UC-04 @E3 @gap
Scenario: E3. Markup must be above 1
  When the platform saves a wheel with k = 1.0
  Then the server answers 422 and no version is created
```
