# Specs

Source of truth for product behaviour, grouped by feature. One file per use case; load only the ones you need.
Written in English on purpose, unlike the rest of the repo (which is in Russian): these files are read by people and coding agents alike.
Gaps and open questions: [gaps.md](gaps.md), shared by all features because a gap often spans several. System overview: [../ARCHITECTURE.md](../ARCHITECTURE.md). Human-readable version with diagrams: Claude Doc "Prize Wheel: Use Cases and Scenarios".

## Features

Every feature folder has a `design.md`. Its preamble says what the feature is, what is in MVP and where the code lives; a simple feature has nothing else, so `design.md` doubles as the folder's readme. A feature with non-obvious mechanics explains them below the preamble. Use cases (`UC-xx-*.md`) are the requirements: acceptance criteria live in them, so there is no separate requirements file. `tasks.md` is optional and holds the feature's work items (in Russian, moved from the root `TODO.md`).

| Feature | What it covers | Use cases | Tasks |
|---|---|---|---|
| [viewer-widget](viewer-widget/design.md) | The wheel the viewer sees on the stream page: spin, result, fairness proof, own history | UC-01 UC-02 UC-03 | [tasks](viewer-widget/tasks.md) |
| [wheel-setup](wheel-setup/design.md) | A model's wheel: menu, chances, price, versions, A/B arms | UC-04 UC-13 | [tasks](wheel-setup/tasks.md) |
| [live-stream](live-stream/design.md) | Selling spins during a stream: admission, prize queue, fulfilment, pause | UC-05 UC-10 UC-12 | [tasks](live-stream/tasks.md) |
| [platform-integration](platform-integration/design.md) | Keys, signatures, webhooks, `widget_token`, embedding | UC-11 | [tasks](platform-integration/tasks.md) |
| [payments](payments/design.md) | Who handles money: platform charges, refunds and promotions; the vendor fee | UC-06 UC-08 UC-14 | [tasks](payments/tasks.md) |
| [operations](operations/design.md) | Disputes, reports, the Platform Control Panel | UC-07 UC-09 | [tasks](operations/tasks.md) |
| [pricing](pricing/design.md) | Spin price and chances from the model's menu; the math in `docs/` and `calc/` | — | [tasks](pricing/tasks.md) |

## Use case index

| ID | File | Actor | MVP | Status | Gaps |
|---|---|---|---|---|---|
| UC-01 | [viewer-widget/UC-01-spin-the-wheel.md](viewer-widget/UC-01-spin-the-wheel.md) | viewer | yes | tested+gap | G9 G17 G18 G19 G20 |
| UC-02 | [viewer-widget/UC-02-verify-fairness.md](viewer-widget/UC-02-verify-fairness.md) | viewer | partial | tested+gap | G12 G20 |
| UC-03 | [viewer-widget/UC-03-view-own-spins.md](viewer-widget/UC-03-view-own-spins.md) | viewer | no | gap | G8 |
| UC-04 | [wheel-setup/UC-04-configure-wheel.md](wheel-setup/UC-04-configure-wheel.md) | operator | yes | tested+gap | G5 G12 |
| UC-05 | [live-stream/UC-05-pause-resume.md](live-stream/UC-05-pause-resume.md) | operator | no | gap | G5 G7 |
| UC-06 | [payments/UC-06-refund-spin.md](payments/UC-06-refund-spin.md) | platform | no | out of scope | — |
| UC-07 | [operations/UC-07-resolve-dispute.md](operations/UC-07-resolve-dispute.md) | operator | no | tested+gap | G2 G4 G5 |
| UC-08 | [payments/UC-08-run-promotion.md](payments/UC-08-run-promotion.md) | operator | platform's | tested+gap | G14 |
| UC-09 | [operations/UC-09-review-reports.md](operations/UC-09-review-reports.md) | operator | no | prototype+gap | G5 G14 |
| UC-10 | [live-stream/UC-10-fulfil-prize.md](live-stream/UC-10-fulfil-prize.md) | model | yes | tested+gap | G2 G3 G12 G20 |
| UC-11 | [platform-integration/UC-11-connect-platform.md](platform-integration/UC-11-connect-platform.md) | platform | yes | tested+gap | G2 G4 G5 G17 G20 G22 G23 |
| UC-12 | [live-stream/UC-12-run-live-stream.md](live-stream/UC-12-run-live-stream.md) | platform | yes | tested+gap | G3 G18 G21 |
| UC-13 | [wheel-setup/UC-13-release-version.md](wheel-setup/UC-13-release-version.md) | vendor | yes | tested+gap | G10 G17 G20 G21 |
| UC-14 | [payments/UC-14-settle-fee.md](payments/UC-14-settle-fee.md) | vendor | yes | gap | G4 |

## MVP scope

MVP is one pilot platform: sell spins, keep the prize queue, compare wheel versions, invoice the fee. Decided 2026-11-29.

- Viewer widget: the wheel the viewer sees and spins is the product and is in MVP. The vendor hosts one script; the platform embeds it on the stream page with a `widget_token` (UC-01, UC-11). It is built from the `experience/` prototype but takes everything from the server (G20).

- Operator interface: API only. The platform configures wheels and marks prizes done through signed API calls from its own backend or config file. Platform Control Panel (G5) is not in MVP.
- Prize responsibility: the vendor is not responsible for unfulfilled prizes and never refunds a drawn spin. Fulfilment, refunds and complaints are the platform's business, in its own wallet; the vendor is not told about refunds (UC-06, G1 closed).
- Stream end: pending prizes close as `unfulfilled` if the stream stays offline past a grace period (placeholder 10 min); no money moves; the queue starts empty next stream (UC-10 E2, G3).
- Fee: revenue share, a percent f of each spin: f × Σ `paid_amount` of committed spins, as the platform reported it at commit. A platform refund after the draw does not change the fee.
- Price: locked at the click; a changed price is re-confirmed (UC-01 A1). Dynamic price is off in MVP (G21), so the "honoured for N s after display" rule waits for it (G9).
- A/B: arms A and B (different k, z) plus a control arm without the wheel. Each model is assigned to an arm by hash of `model_id` for the whole period (2–4 weeks); never per viewer (UC-13 A1, G10). The platform exports menu spending per model and day.
- Promotions (UC-08): the platform's own business; it charges by its own rules and confirms the amount it charged. Nothing to build on the vendor side.
- Partial: UC-02 keeps the fairness endpoint (done); the check screen in the widget is not in MVP.
- Not MVP: UC-03 history, UC-05 manual pause, UC-07 disputes, UC-09 reports dashboard. Out of scope: UC-06 vendor refund.

Every MVP use case was revisited one by one before development; `revisited:` in the front matter marks a finished pass.

## Actors

- viewer: presses Spin, waits for the prize. Uses the widget only.
- operator: platform staff. Configures wheels per `model_id`, marks prizes done, resolves disputes, runs promotions, reads reports. In MVP works through the platform's own backend or config file (API only); Platform Control Panel (G5) later.
- platform: platform backend. On `spin.requested` decides and takes payment (balance, limits, promotions are its business), then confirms with the paid amount or cancels with a message. Reports stream state, shows the queue to the model. Responsible for prize fulfilment and any refund after the draw.
- model: performs prizes on stream. Configures nothing; no interface of her own.
- vendor: us. Owns price (its pricing algorithm is never disclosed to the platform; the platform picks k on the vendor's advice), admission (model capacity), draw, prize queue, audit log (`server/`, `calc/`) and the viewer widget the platform embeds. Never sees the viewer's balance, limits or promotions.

## File format

```
---
id, title, actor, supporting, mvp, status, gaps, questions, depends, revisited   # YAML front matter
---
Goal / Trigger / Pre / Post      # one line each
MVP: ... / Not MVP. / Rule: ...  # optional notes after Post
## Main                          # numbered steps
## Alternatives                  # A<n> (from step n): ... goal still reached
## Exceptions                    # E<n> (from step n): ... goal not reached
## Acceptance                    # Gherkin: one scenario per Main, A<n>, E<n>
```

Each step ends with `[status: evidence]`; a `gap` names its G# from gaps.md. Steps outside the vendor's system say so (`[platform]`, `[outside the system]`).

| status | meaning |
|---|---|
| tested | in `server/`, covered by `server/test/api.test.js` (line given as `T:<line>`) |
| server | in `server/`, no test |
| spec | in `api/openapi.yaml` or `api/README.md` only, or code differs |
| prototype | only in `experience/` (browser, no API) |
| gap | nowhere; see gaps.md |

Front matter `status` joins the step statuses present, best first (`tested+gap`); `out of scope` for a use case the vendor does not build. `mvp`: `yes`, `partial` (the note says which part), `no`, or `platform's` (the platform does it; nothing to build on the vendor side). `gaps` and `questions` list every open G# and every Q# the file mentions, and gaps.md lists the use case back; closed gaps may be mentioned without being listed.

Gherkin: one scenario per Main/A<n>/E<n>, title starts with its ID ("A1. ..."), tags `@UC-xx @main|@A<n>|@E<n> @tested|@server|@gap`. Scenarios describe the target behaviour. `@tested` must keep passing; `@server` is implemented but needs a test; `@gap` is work to do.

Scope: product (`api/`, `server/`, `calc/`, the viewer widget). `experience/` is a reference prototype; the production widget is built from it (G20).
