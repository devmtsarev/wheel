# Live stream

Spins are sold only while the model is live and can still perform the prize. Every won prize enters the model's queue and is closed as performed or not performed. The platform reports the stream state; the server decides admission and keeps the queue.

- **MVP:** stream state and admission (UC-12), the prize queue with statuses `pending`, `done`, `unfulfilled` (UC-10, G2), closing pending prizes after the stream ends (G3), refusing spins while offline (G18). Manual pause (UC-05, G7) is not MVP.
- **Code:** admission and the dynamic price step in [`server/src/admission.js`](../../server/src/admission.js); queue and state in [`server/src/store.js`](../../server/src/store.js); `PUT /models/{id}/stream`, `POST /queue/{id}/complete` in [`server/src/app.js`](../../server/src/app.js).
- **Math and simulation:** [`docs/model.md`](../../docs/model.md), section «Очередь модели и динамика эфира».

| Use case | MVP |
|---|---|
| [UC-12 Run a live stream](UC-12-run-live-stream.md) | yes |
| [UC-10 Fulfil a prize](UC-10-fulfil-prize.md) | yes |
| [UC-05 Pause and resume the wheel](UC-05-pause-resume.md) | no |

## Admission rule

Before the platform is asked to charge, the server checks that the stream is live and that

```
queue length < queue_limit   and   queued durations + longest prize + buffer_s ≤ time left
```

The longest prize of the wheel is used because the outcome is unknown before the draw; picking a prize to fit the remaining time would be a hidden change of chances. Spins awaiting payment reserve their place and worst-case duration (G16). Without `ends_at` only the queue limit applies. A refusal comes with a reason (`queue_full`, `stream_ending`, `model_offline`), and the widget shows a pause, not an error.

## Prize statuses

`pending` → `done` when the platform marks it performed, or → `unfulfilled` when the platform closes it or the stream stays offline past the grace period (placeholder 10 min). Both final statuses move no money: fulfilment, refunds and complaints are the platform's. Each change is sent to the platform (`prize.updated` webhook) and to the winner's widget.

## Dynamic price

The code can step the price with queue load, but it is off in MVP: A/B arms differ in price, and a moving price would blur the comparison (G21).
