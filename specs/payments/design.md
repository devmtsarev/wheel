# Payments

Money stays with the platform. It charges the viewer in its own wallet by its own rules (balance, limits, promotions) and tells the vendor how much it charged. The vendor never sees balances, never asks for money and never refunds. The vendor's fee is a share of what the platform charged.

- **MVP:** settlement of the fee (UC-14): persistent spin records with paid amounts and a monthly export to match against the platform's (G4). Promotions run entirely in the platform's systems (UC-08); refunds are out of scope for the vendor (UC-06).
- **Fee:** f × Σ `paid_amount` of committed spins, as reported at commit, 0 included. A refund the platform makes after the draw does not change the fee and is not reported. The rate is preliminary.
- **Code:** commit and cancel in [`server/src/app.js`](../../server/src/app.js); spin records in [`server/src/store.js`](../../server/src/store.js) (SQLite).
- **Math:** [`docs/model.md`](../../docs/model.md), sections «Базовая цена, скидки и фриспины» and «Конфликт интересов и схема оплаты».

| Use case | MVP |
|---|---|
| [UC-14 Settle the vendor fee](UC-14-settle-fee.md) | yes |
| [UC-08 Run a promotion](UC-08-run-promotion.md) | platform's |
| [UC-06 Refund a spin](UC-06-refund-spin.md) | out of scope |
