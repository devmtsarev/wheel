# Pricing

How the spin price and the chances follow from a model's menu. The viewer pays a fixed price per spin; over many spins the price is k times the average menu value of the prizes (k > 1), so the wheel sells the model's services above menu prices while one spin stays cheaper than the attractive prizes. An empty sector (z > 0) is part of every wheel.

The pricing algorithm is the vendor's and is not disclosed to the platform; the platform picks k from the vendor's recommended starting sets.

- **Formulas:** one source, [`calc/model.js`](../../calc/model.js), tested against the numbers of the document in [`calc/model.test.js`](../../calc/model.test.js). The server, the calculator and `calc/price.js` all call it.
- **Derivation:** [`docs/model.md`](../../docs/model.md) (page: https://devmtsarev.github.io/wheel/docs/), calculator: https://devmtsarev.github.io/wheel/calc/.
- **Research:** [`experiments/return-control/`](../../experiments/return-control/README.md), simulations of adaptive pricing, not connected to production.
- **Use cases:** none of its own; pricing is applied in [wheel-setup](../wheel-setup/design.md) (UC-04) and measured by the A/B test (UC-13).

`docs/` and `calc/` stay where they are: GitHub Pages serves them from those paths.
