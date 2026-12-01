# Operations

What platform staff need after spins are sold: answering viewer complaints with evidence, reading reports, and later a Platform Control Panel to do it without API calls.

- **MVP:** nothing beyond the settlement export ([payments](../payments/design.md)). Disputes and refunds are the platform's business; the vendor supplies fairness data (UC-02) and prize status (UC-10). Support works in the platform's own tools.
- **After the pilot:** Platform Control Panel per `model_id` (G5) with wheel setup, pause, closing prizes, reports and operator accounts; report API with pagination and aggregates (G14); readable audit log (G4).
- **Code:** prototype screens in [`experience/operator`](../../experience/operator/) and [`experience/manage`](../../experience/manage/), browser-only and not connected to the server.

| Use case | MVP |
|---|---|
| [UC-07 Resolve a viewer dispute](UC-07-resolve-dispute.md) | no |
| [UC-09 Review wheel reports](UC-09-review-reports.md) | no |
