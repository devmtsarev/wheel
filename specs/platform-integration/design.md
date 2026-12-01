# Platform integration

What the platform does to sell spins: sign API calls, receive webhooks, charge in its own wallet and confirm the amount, issue a `widget_token` for each viewer and embed the widget script on the stream page.

In one line for the platform: our widget on the stream page; on your side, payment confirmation through your wallet and a few API calls.

- **MVP:** one pilot platform. Licence key and secrets from environment variables (G22), `widget_token` bound to `model_id` (G17). Rate limits (G23) and key rotation are not MVP.
- **Code:** signatures and widget tokens in [`server/src/sign.js`](../../server/src/sign.js); webhooks with retries in [`server/src/webhooks.js`](../../server/src/webhooks.js); reference platform in [`server/mock-platform.js`](../../server/mock-platform.js).
- **Contract:** [`api/openapi.yaml`](../../api/openapi.yaml) and [`api/README.md`](../../api/README.md).

| Use case | MVP |
|---|---|
| [UC-11 Connect a platform](UC-11-connect-platform.md) | yes |

## What the platform builds

1. **Stream page:** embed the vendor script and issue a short-lived `widget_token` per viewer from its backend (`model_id`, `viewer_id`, optional `display_name`).
2. **Payment:** on the `spin.requested` webhook, charge by its own rules, then `POST /spins/{id}/commit` with `paid_amount`, or `POST /spins/{id}/cancel` with a message for the viewer.
3. **Stream state:** `PUT /models/{id}/stream` when the model goes live or offline, with `ends_at` if known ([live-stream](../live-stream/design.md)).
4. **Prizes:** `POST /queue/{id}/complete` when a prize is performed.
5. **Wheels:** `POST /wheels` from its own config or admin tool ([wheel-setup](../wheel-setup/design.md)).
6. **Pilot data:** menu spending per model and day.

Every request is signed: `HMAC-SHA256(secret, "{ts}.{METHOD}.{path}.{sha256(body)}")`, window ±300 s. Webhooks carry the same signature and are retried for 24 h; the platform deduplicates by `event_id`. If a strict content security policy blocks the widget's own WebSocket, the host page relays the same events by `postMessage` (UC-11 A1, only if the pilot needs it).
