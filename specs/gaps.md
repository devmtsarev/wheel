# Gaps and open questions

Priority: MVP gaps before the pilot (scope: [README](README.md#mvp-scope)). Proposals are drafts, not decisions, unless marked decided. Every `[gap]` step and `@gap` scenario in a use case names one of these IDs; `TODO.md` tracks the work by the same IDs.

## Gaps

MVP gaps first, then later ones, then closed ones.

| ID | Gap | UCs | MVP | Proposal | Change in |
|---|---|---|---|---|---|
| G20 | No production widget: the viewer's wheel exists only as a browser prototype (`experience/embed`, `experience/player`) with localStorage, a demo wallet, refunds and its own price formula | 01 02 10 11 13 | yes | Decided: the widget is the product the viewer sees and is MVP. The vendor hosts one script; the platform embeds it on the stream page and passes a `widget_token` (UC-11). Built from the prototype's launcher and wheel UI; all data from the server: wheel, chances incl. the empty sector, price (`GET /wheels/{id}/public`), spin (`POST /spins` with `shown_price` and `Idempotency-Key`), events over WS. Screens: wheel + price; "waiting for payment"; the platform's cancel message; result; paused / `model_offline`; re-confirm on `price_changed`; prize performed / not performed; hidden for a control-arm model. No wallet, refunds or formula in the widget. Allowlist of the platform's origins for framing, CORS and `postMessage`. Fairness check screen is not MVP (UC-02). Must work on phones (iOS Safari, touch) | new component (from `experience/embed`, `experience/player`), server |
| G2 | Prize has only `pending`/`done` | 07 10 11 | yes | Decided: add `unfulfilled` (final, no money moves); `deferred`, `rejected`, `expired` not needed. `POST /queue/{id}/unfulfilled` {reason}; final statuses → 409 on change. Every change → webhook `prize.updated` to the platform + WS `prize.updated` to the winner's widget. Empty outcome never enters the queue | openapi, api/README, server |
| G3 | Prizes stay pending after stream end | 10 12 | yes | Decided: on `live=false` sales stop at once; pending prizes wait a grace period (platform setting, placeholder 10 min); still offline after it → all `unfulfilled`, queue empty, `prize.updated` per prize. Back live within it → prizes stay pending | openapi, server |
| G4 | Settlement export outstanding; spins and webhook deliveries persist in SQLite | 07 11 14 | yes | Persistent storage for spins, paid amounts and the webhook retry queue; `GET /reports/settlement?from&to`; a script that matches it with the platform's export by `spin_id`; the export format agreed with the platform. Readable audit (`GET /audit`) is not MVP | server, openapi, contract |
| G9 | Displayed price vs locked price undefined | 01 | yes | Decided for MVP: price locked at the click; changed price → 409 `price_changed`, viewer re-confirms (current behaviour). `shown_price` mandatory (422 without it). Remove the 30 s hold: `price_valid_for_s` in `WheelPublic` and `PRICE_VALID_FOR_S` in the server. "Honoured N s after display" returns with dynamic price, after MVP | openapi, server |
| G10 | No A/B test | 13 | yes | Decided: experiment = period (2–4 weeks, 4 preferred) + salt + arms A {k, z}, B {k, z}, control (no wheel). Model → arm by hash(salt, `model_id`), fixed for the period; never per viewer or per day (no personalisation). `experiment_id`, `arm` in `Spin`; `GET /experiments/{id}` lists `model_id → arm`; platform exports menu spending per model and day | openapi, server, contract |
| G12 | Wheel settings lag product decisions | 02 04 10 | yes | Decided: input = items {name, price, duration_s required, role?} + k > 1 + z > 0 (per wheel, platform default); no weights, chances from `suggestChances`, price = round(k × EV). Starts in `calc/model.js`: LIMITS `kMax: 1`, `emptyMax: 0` contradict k > 1, z > 0 | calc, openapi, server |
| G15 | Widget spin request idempotency | 01 | closed | Accept `Idempotency-Key` on `POST /spins` from the widget, scoped to `viewer_id` | server, api/README |
| G16 | Reserve model capacity for pending requests | 01 12 | closed | Admission counts `requested` spins (their worst-case duration) towards queue limit and time; commit beyond capacity is still accepted, because the platform already charged | server (admission.js) |
| G17 | `widget_token` bound to `wheel_id`: breaks on republish, can't follow the A/B arm | 01 11 13 | yes | Decided: token claims `model_id`, `viewer_id`, `exp`, optional `display_name`; server resolves the active version and the model's arm. WS room by `model_id` | openapi, api/README, server |
| G18 | Admission ignores `live`: spins sold while the model is offline | 01 12 | yes | Decided: refuse with 409 reason `model_offline` (new value in `AdmissionError.reason`) unless the stream is live; `ends_at` stays optional | openapi, api/README, admission.js |
| G19 | `spin.created` broadcasts the winner's internal `viewer_id` to every viewer | 01 | yes | Decided: optional `display_name` claim in `widget_token`; broadcast carries it or "a viewer", never `viewer_id` | openapi, api/README, server |
| G21 | Dynamic price can be switched on per wheel | 12 13 | yes | Decided: off in MVP, because A/B arms differ in price and a moving price blurs the comparison. The server ignores `dynamic_price.enabled`; the code stays for after the pilot | server (admission.js) |
| G22 | Real secrets would live in `server/config.json` | 11 | yes | Server reads the licence key, signing, webhook and widget secrets from environment variables; `config.json` keeps only demo values for `npm run demo` | server |
| G5 | No Platform Control Panel | 04 05 07 09 11 | no | MVP is API only. Later: vendor-hosted UI per `model_id`. Screens: `experience/operator`, `experience/manage` | new component |
| G7 | No manual pause | 05 | no | `paused` flag in `StreamState` or `POST /models/{id}/pause|resume`; admission reason `paused` | openapi, admission.js |
| G8 | Viewer can't see prize status or history | 03 | no | Prize status in `GET /spins/{id}`; own spins via `widget_token`, paged | openapi, server |
| G14 | No report API | 08 09 | no | Pagination for `GET /spins`; aggregates endpoint | openapi, server |
| G23 | No rate limits | 11 | no | Described in api/README (20 rps read, 5 rps write), not in the server. One trusted pilot platform with signed requests | server |
| G1 | ~~No refund record after the draw~~ | 06 | out of scope | Closed 2026-11-29: the vendor is not told about refunds. Refunds are the platform's business in its own wallet and do not change the fee. No `POST /spins/{id}/refund`, no `spin.refund_requested` | — |
| G6 | ~~Platform's decline reason not shown to the viewer~~ | 01 | — | Closed: `POST /spins/{id}/cancel` {message} → WS `spin.cancelled` | — |
| G11 | ~~Vendor validates promotions~~ | 01 08 | — | Closed: platform reports `paid_amount` in commit; promo codes and S_min checks removed | — |
| G13 | ~~Spending limits, jurisdiction~~ | 01 | — | Out of scope: the platform enforces them before confirming payment (UC-01 E2) | — |

## Open questions

| ID | Question | UCs | Status |
|---|---|---|---|
| Q8 | Upper limit for markup k (and the platform price ceiling); starting k for the first wheels | 04 13 | Starting k answered: the platform picks k; the vendor advises starting parameter sets for testing the wheel (already chosen). Upper limit open; working assumption: platform setting, required at onboarding |
| Q1 | Who marks a prize done: operator, or model via a button on the platform's stream screen? | 10 | Answered for MVP: the platform calls `POST /queue/{id}/complete`; who presses the button on its side is the platform's choice |
| Q2 | Does the platform config file stay supported next to the panel; which wins on conflict? | 04 | Moot for MVP: no panel, API only |
| Q3 | Who may refund after the draw? | 06 | Answered: nobody on the vendor side; the platform in its own wallet |
| Q4 | How long does a deferred prize live; is viewer consent required? | 10 | Answered: no deferral; pending prizes close as `unfulfilled` after the stream-offline grace period |
| Q5 | Is a refund excluded from the fee base; does the vendor earn on free spins? | 06 14 | Answered: refunds don't change the fee; fee = f × `paid_amount`, so a free spin (0) earns 0 |
| Q6 | On mismatch: platform wins on money, vendor on draws? | 14 | Answered: the platform's wallet decides the fee; mismatches go on a monthly review list; vendor log decides what was drawn and on which version. Since the platform reports `paid_amount` at commit, the ledgers match unless one side has a bug |
| Q7 | Who is liable to the viewer for an unfulfilled prize? | 07 10 | Answered: the platform |

Working assumptions for open questions keep values configurable.
