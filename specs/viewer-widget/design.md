# Viewer widget

The wheel the viewer sees and spins on the stream page. It is the product the viewer touches, so it is in MVP. The vendor hosts one script; the platform embeds it on the stream page and passes a short-lived `widget_token` (see [platform-integration](../platform-integration/design.md)).

The widget never handles money. It shows the wheel, chances and price from the server, sends the spin request, waits while the platform charges, and shows the result or the platform's decline message. It has no wallet, no refunds and no price formula of its own.

- **MVP:** spinning (UC-01) with the screens listed in G20; the fairness endpoint (UC-02, done on the server). The fairness check screen in the widget and the viewer's own history (UC-03) come after the pilot.
- **Code:** the production widget does not exist yet (G20). It is to be built from the prototype in [`experience/embed`](../../experience/embed/) and [`experience/player`](../../experience/player/), which today runs on localStorage with a demo wallet and its own price formula. Server side: `POST /spins`, `GET /wheels/{id}/public`, WebSocket in [`server/src/app.js`](../../server/src/app.js).
- **Contract:** [`api/README.md`](../../api/README.md), sections «Порядок вращения», «WebSocket для виджета», «Доступ виджета».

| Use case | MVP |
|---|---|
| [UC-01 Spin the wheel](UC-01-spin-the-wheel.md) | yes |
| [UC-02 Verify a spin's fairness](UC-02-verify-fairness.md) | partial: endpoint only |
| [UC-03 View own spins and prizes](UC-03-view-own-spins.md) | no |

## Look and sound

The platform picks one skin for its whole site with `data-wheel-skin`: `velvet` (default) or `neon`. Sector labels have no icons, because prizes differ per model. The wheel always stops at the centre of the drawn sector and never stages a near miss; the jackpot is recognised by the item's `role`. Sound is synthesised in the browser and on by default; the viewer can mute it. Details: [`experience/README.md`](../../experience/README.md#wheel-skins-and-sound).

## Price shown and price charged

The price is locked at the click: the widget sends `shown_price`, and if the current price differs the server answers 409 `price_changed`, so the viewer confirms the new price again (G9). Dynamic price is off in MVP, so this happens only when a new wheel version is published.

## Provable fairness

The outcome is fixed before payment and checkable after it ([`server/src/fair.js`](../../server/src/fair.js)):

1. Before the draw the server publishes `SHA-256(server_seed)`.
2. After the platform confirms payment, the roll is `HMAC-SHA256(server_seed, "{client_seed}:{nonce}")`, mapped without bias to 0…999 999 and matched against cumulative chances in parts per million.
3. The server then reveals `server_seed`; anyone can recompute the roll with `GET /spins/{id}/fairness`.

Chances are fixed in the wheel version before the spin and cannot change after payment.
