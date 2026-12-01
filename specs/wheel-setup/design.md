# Wheel setup

A wheel belongs to one model (`model_id`) and is built from that model's menu. The platform sends the menu items and the markup; the server derives chances and price, validates the wheel and publishes it as a new immutable version. During the pilot the same mechanism runs the A/B experiment: each model gets the parameters of its arm, or no wheel in the control arm.

- **MVP:** configuration through the API only (UC-04), no Control Panel (G5). Versions and the A/B experiment with arms A, B and control (UC-13, G10).
- **Inputs:** items with name, menu price and `duration_s`; markup k > 1; empty-sector share z > 0 (G12). No manual weights: chances come from prices (`suggestChances` in [`calc/model.js`](../../calc/model.js)), price = round(k × EV). The math is in [pricing](../pricing/design.md).
- **Code:** `POST /wheels`, `POST /pricing/quote` in [`server/src/app.js`](../../server/src/app.js); validation in [`server/src/pricing.js`](../../server/src/pricing.js), formulas in [`calc/model.js`](../../calc/model.js).
- **Open:** upper limit for k (Q8); defaults in `calc/model.js` and `openapi.yaml` still say k ≤ 1 and z = 0 (G12).

| Use case | MVP |
|---|---|
| [UC-04 Configure a model's wheel](UC-04-configure-wheel.md) | yes |
| [UC-13 Release a new wheel version and run an A/B test](UC-13-release-version.md) | yes |

## Versions

Every publish creates a version with its own `content_hash` and retires the previous one. A spin keeps the version it was drawn with, so price, chances and the fairness proof of old spins never change.

## A/B experiment

An experiment is a period (2–4 weeks, 4 preferred), a salt and arms: A {k, z}, B {k, z} and control without a wheel. A model is assigned to an arm by hash(salt, `model_id`) for the whole period: never per viewer or per day, so everyone in a room sees the same wheel. Every spin records `experiment_id` and `arm`; the platform exports menu spending per model and day to measure the effect against control. Dynamic price stays off during the experiment (G21).
