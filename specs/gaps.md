# Gaps and open questions

Priority: MVP gaps before the pilot (scope: [README](README.md#mvp-scope)). Proposals are drafts, not decisions, unless marked decided.

## Gaps

| ID | Gap | UCs | MVP | Proposal | Change in |
|---|---|---|---|---|---|
| G1 | ~~No refund record after the draw~~ | 06 | out of scope | Closed 2026-11-29: the vendor is not told about refunds. Refunds are the platform's business in its own wallet and do not change the fee. No `POST /spins/{id}/refund`, no `spin.refund_requested` | — |
| G2 | Prize has only `pending`/`done` | 10 | yes | Decided: add `unfulfilled` (final, no money moves); `deferred`, `rejected`, `expired` not needed. `POST /queue/{id}/unfulfilled` {reason}; final statuses → 409 on change. Every change → webhook `prize.updated` to the platform + WS `prize.updated` to the winner's widget. Empty outcome never enters the queue | openapi, server |
| G3 | Prizes stay pending after stream end | 10 12 | yes | Decided: on `live=false` sales stop at once; pending prizes wait a grace period (platform setting, placeholder 10 min); still offline after it → all `unfulfilled`, queue empty, `prize.updated` per prize. Back live within it → prizes stay pending | openapi, server |
| G4 | No persistence or settlement export | 14 | yes | Persistent storage for spins, paid amounts and the webhook retry queue; `GET /reports/settlement?from&to`. Readable audit (`GET /audit`) is not MVP | server, openapi |
| G5 | No Platform Control Panel | 04 05 07 09 | no | MVP is API only. Later: vendor-hosted UI per `model_id`. Screens: `experience/operator`, `experience/manage` | new component |
| G6 | ~~Platform's decline reason not shown to the viewer~~ | 01 | — | Closed: `POST /spins/{id}/cancel` {message} → WS `spin.cancelled` | — |
| G7 | No manual pause | 05 | no | `paused` flag in `StreamState` or `POST /models/{id}/pause|resume`; admission reason `paused` | openapi, admission.js |
| G8 | Viewer can't see prize status or history | 03 | no | Prize status in `GET /spins/{id}`; own spins via `widget_token`, paged | openapi, server |
| G9 | Displayed price vs locked price undefined | 01 | partial | Decided for MVP: price locked at the click; changed price → 409 `price_changed`, viewer re-confirms (current behaviour). `shown_price` mandatory (422 without it); fix the "30 s" wording in api/README. "Honoured N s after display" returns with dynamic price, after MVP | api/README, server |
| G10 | No A/B test | 13 | yes | Decided: experiment = period (2–4 weeks) + salt + arms A {k, z}, B {k, z}, control (no wheel). Model → arm by hash(salt, `model_id`), fixed for the period; never per viewer (no personalisation). `experiment_id`, `arm` in `Spin`; `GET /experiments/{id}` lists `model_id → arm`; platform exports menu spending per model and day | openapi, server, contract |
| G11 | ~~Vendor validates promotions~~ | 01 08 | — | Closed: platform reports `paid_amount` in commit; promo codes and S_min checks removed | — |
| G12 | Wheel settings lag product decisions | 04 02 | yes | Decided: input = items {name, price, duration_s required, role?} + k > 1 + z > 0 (per wheel, platform default); no weights, chances from `suggestChances`, price = round(k × EV). Starts in `calc/model.js`: LIMITS `kMax: 1`, `emptyMax: 0` contradict k > 1, z > 0 | calc, openapi, server |
| G13 | ~~Spending limits, jurisdiction~~ | — | — | Out of scope: the platform enforces them before confirming payment (UC-01 E2) | — |
| G14 | No report API | 09 08 | no | Pagination for `GET /spins`; aggregates endpoint | openapi, server |
| G15 | Widget spin requests are not idempotent | 01 | yes | Accept `Idempotency-Key` on `POST /spins` from the widget, scoped to `viewer_id` | server, api/README |
| G16 | Spins awaiting payment don't reserve model capacity | 01 12 | yes | Admission counts `requested` spins (their worst-case duration) towards queue limit and time; commit beyond capacity is still accepted, because the platform already charged | server (admission.js) |
| G17 | `widget_token` bound to `wheel_id`: breaks on republish, can't follow the A/B arm | 11 01 13 | yes | Decided: token claims `model_id`, `viewer_id`, `exp`, optional `display_name`; server resolves the active version and the model's arm. WS room by `model_id` | openapi, api/README, server |
| G18 | Admission ignores `live`: spins sold while the model is offline | 12 01 | yes | Decided: refuse with 409 reason `model_offline` (new value in `AdmissionError.reason`) unless the stream is live; `ends_at` stays optional | openapi, admission.js |
| G19 | `spin.created` broadcasts the winner's internal `viewer_id` to every viewer | 01 | yes | Decided: optional `display_name` claim in `widget_token`; broadcast carries it or "a viewer", never `viewer_id` | openapi, api/README, server |

## Open questions

| ID | Question | UCs | Status |
|---|---|---|---|
| Q1 | Who marks a prize done: operator, or model via a button on the platform's stream screen? | 10 | Answered for MVP: the platform calls `POST /queue/{id}/complete`; who presses the button on its side is the platform's choice |
| Q2 | Does the platform config file stay supported next to the panel; which wins on conflict? | 04 | Moot for MVP: no panel, API only |
| Q3 | Who may refund after the draw? | 06 | Answered: nobody on the vendor side; the platform in its own wallet |
| Q4 | How long does a deferred prize live; is viewer consent required? | 10 | Answered: no deferral; pending prizes close as `unfulfilled` after the stream-offline grace period |
| Q5 | Is a refund excluded from the fee base; does the vendor earn on free spins? | 14 | Answered: refunds don't change the fee; fee = f × `paid_amount`, so a free spin (0) earns 0 |
| Q6 | On mismatch: platform wins on money, vendor on draws? | 14 | Answered: the platform's wallet decides the fee; mismatches go on a monthly review list; vendor log decides what was drawn and on which version. Since the platform reports `paid_amount` at commit, the ledgers match unless one side has a bug |
| Q7 | Who is liable to the viewer for an unfulfilled prize? | 10 | Answered: the platform |
| Q8 | Upper limit for markup k (and the platform price ceiling); starting k for the first wheels (TODO 1) | 04 13 | Open; working assumption: platform setting, required at onboarding |

Working assumptions for open questions keep values configurable.
