---
id: UC-11
title: Connect a platform
actor: platform
supporting: [vendor]
mvp: yes
status: tested+gap
gaps: [G2, G4, G5, G17, G20, G22, G23]
depends: []
revisited: 2026-11-29
---
Goal: integrate wallet, webhooks and widget so spins can be sold securely; the widget stays a drop-in script.
Trigger: signed contract.
Pre: none.
Post: signed API calls work; webhooks received; widget runs on stream pages.

## Main
1. Vendor issues licence key `wl_…`, request-signing secret, webhook secret, widget secret. The server reads secrets from environment variables, not `config.json`. One pilot platform; key rotation is not MVP. [spec: api/README "Доступ и подпись" | gap: teaching secrets in server/config.json, G22]
2. Platform signs every request: `X-Wheel-Signature = hex(HMAC-SHA256(secret, "{ts}.{METHOD}.{path}.{sha256(body)}"))`, window ±300 s. [tested: T:42]
3. Platform runs a webhook receiver for `spin.requested`, `spin.result`, `spin.expired`, `prize.updated`; retried 1 s, 10 s, 60 s, 5 min, 30 min, hourly to 24 h; dedup by `event_id`. No answer carries money. [server: webhooks.js; retries in memory, persistence is G4 | gap: prize.updated, G2]
4. Platform wires its payment rules to `spin.requested`: charge, then `POST /spins/{id}/commit` {paid_amount} before `expires_at`, or `POST /spins/{id}/cancel` {message}. [tested: T:48, T:103, T:114; reference: server/mock-platform.js]
5. Platform embeds the vendor's widget script on the stream page and issues `widget_token` per viewer: JWT HS256 with the widget secret, ≤15 min, claims `model_id`, `viewer_id`, optional `display_name`, `exp`. The server resolves the active version and the model's A/B arm (UC-13) itself, so republishing a wheel does not invalidate tokens. [gap: token carries `wheel_id` today, app.js:106, G17; no production widget, G20]
6. Platform configures the first wheel through the API (UC-04). Control Panel accounts are not MVP (G5). [tested: T:25]

## Alternatives
- A1 (from step 5) Strict CSP blocks the widget's own WebSocket: the host page relays the same events to the widget via `postMessage`. Built only if the pilot platform needs it. [spec: api/README "Fallback postMessage" | gap: G20]

## Exceptions
- E1 (from step 2) Bad signature or stale timestamp: 401 `invalid_signature` | `stale_timestamp`. [tested: T:42 (signature)]
- E2 (any step) Too many requests: over 20 rps read / 5 rps write → 429 with `Retry-After`. Not MVP: one trusted pilot platform with signed requests. [spec | gap: not implemented, G23]

## Acceptance
```gherkin
Feature: UC-11 Connect a platform

@UC-11 @main @tested
Scenario: Main. Platform connected
  Given the platform has a licence key and signing secrets
  When it sends a signed request
  Then the request is accepted
  When a spin is requested
  Then the platform receives spin.requested and can confirm it with the paid amount

@UC-11 @main @gap
Scenario: Main. Widget token survives a republish
  Given a viewer holds a widget_token for model "model-1"
  When the platform publishes a new wheel version for "model-1"
  Then the same token still opens the wheel
  And the widget shows the new version

@UC-11 @A1 @gap
Scenario: A1. Strict content security policy (only if the pilot needs it)
  Given the stream page forbids the widget's own connection
  When a spin result is produced
  Then the page relays the same event to the widget by postMessage

@UC-11 @E1 @tested
Scenario: E1. Unsigned request rejected
  Given a request without X-Wheel-Signature
  When it reaches the API
  Then it is rejected and nothing is executed

@UC-11 @E2 @gap
Scenario: E2. Rate limit (not MVP)
  Given the platform sends 12 write requests within one second
  Then the requests above the limit get 429 with Retry-After
```
