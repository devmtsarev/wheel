# Embedded wheel experience

A buildless, browser-local implementation of three distinct interfaces. The original demo and calculator remain available unchanged.

How this prototype's pricing relates to the shared model in `calc/`: it is one configuration of that model (chances inversely proportional to price, 20% overhead above menu value, an empty sector). The derivation is in `docs/model.md`, section «Альтернативная модель: наценка поверх меню». The code here still uses its own formula.

Serve the repository over localhost (Web Crypto and Web Locks require a secure context):

```sh
python3 -m http.server 8774 --bind 127.0.0.1
```

- Demo gallery and interactive pricing scenarios: http://127.0.0.1:8774/experience/demos/
- Player + example host website: http://127.0.0.1:8774/experience/
- Stream operator overlay: http://127.0.0.1:8774/experience/operator/
- Separate management dashboard: http://127.0.0.1:8774/experience/manage/

Open these in the same browser and origin to share data. Each begins with zero spins and a 400-token demo wallet. Spin in the player, complete/refund in the operator panel, and watch management metrics update. Pausing blocks new spins but preserves pending prizes. Refunding returns the original charged price, even after a price version change.

## Structure

- `embed/wheel.js`: one-script launcher, Shadow DOM wrapper and isolated player iframe; validates origin and source for iframe messages.
- `player/`: original Russian wheel UI extracted into `original-wheel.js`, with its center spin button, themes, odds, session spending, result dialog and seed verification; `player.js` adapts it to the shared ledger.
- `operator/`: separate stream workspace overlay, fulfilment queue, refunds and pause/resume.
- `manage/`: reporting periods, spending/refunds, value win rate, jackpots, prize frequencies, CSV, versioned price settings and embed instructions.
- `shared/store.js`: local adapter, serialized writes through Web Locks, persisted spin snapshots and cross-tab storage events.

Browser storage is not a backend or security boundary. There is one demo viewer and one stream; management and operator pages intentionally have no authentication. Tokens have no cash conversion. No paid/free promotional spins are implemented. The original HMAC-SHA256 commit/reveal controls now work against persisted demo epochs. Seeds live in local storage, so this demonstrates verification mechanics rather than an independent fairness guarantee. Previous spins without proof data are retained in reports but excluded from epoch verification. Player spins have no session spending cap. Only an insufficient token balance or an operator pause blocks a spin. Insufficient balance exposes a Get tokens action that adds 200 demo tokens; production must connect that action to the company wallet flow.

Operators supply direct-purchase action prices and aggregate overhead; spin price and all probabilities are automatic. With n actions, direct prices C_i, overhead multiplier M = 1 + markup/100, and inverse-price sum H = sum(1/C_i), the feasible price ceiling is M*n/H. We target 20% no prize by calculating S = max(1, floor(0.8*M*n/H)) whole tokens. Then p_i = S/(M*n*C_i), with the remaining probability assigned to no prize. The 20% target is an explicit product default, not a consequence of inverse pricing. Whole-token rounding can move the actual no-prize rate. Each action contributes equally to expected reward value; doubling its direct price halves its chance before rounding.

All action chances are floored to integer ppm, with rounding remainder assigned to no prize. Thus aggregate reward EV is at or just below S/M and effective overhead is at least requested. The store ignores supplied manual spin prices and weights. Editing an action price, adding/removing actions or editing overhead recalculates the preview; saving publishes price and chances together as a new version. Existing balances and spin snapshots are preserved, including original refund amounts. Legacy menus are automatically repriced on migration. The current example menu at +20% produces a 20-token spin and approximately 21.81% no prize.

There are no arbitrary token-price or overhead caps. Positive whole-token prices must be exactly representable as JavaScript safe integers; the current draw protocol has one-in-a-million resolution. Unrepresentable probabilities are rejected explicitly instead of silently changing the inverse-price rule. The original calculator remains unchanged and describes a different model.

No-prize outcomes are charged spins with `no-prize` status. They count in spending and rate denominators, never enter the pending fulfilment queue, and have no payout. All awarded prizes are fixed experiences: there are no cash, token-reward, transfer or cash-out operations. Operator rejection refunds the original charge; it is not a prize.

The default player surface is transparent, with a wheel, priced spin action and Details button. Odds, session spending, proof controls, themes and history require opening Details. Sector percentages are omitted; exact odds remain accessible in Details. Equal-size sectors are decorative and this is disclosed there.

## Production integration boundary

The production viewer widget is MVP and is built from `embed/` and `player/` (gap G20 in [`specs/gaps.md`](../specs/gaps.md); feature [`specs/viewer-widget`](../specs/viewer-widget/design.md)). The contract is `api/`: the platform charges, then confirms the spin with the amount it charged. The prototype's wallet, refunds and price formula do not carry over:

1. The platform backend issues a short-lived `widget_token` per viewer (`model_id`, `viewer_id`, optional `display_name`). Never put credentials in the embed script or URL.
2. The server owns wheel versions, chances, price, randomness, admission and idempotent spin creation. It never sees balances, limits or promotions: the platform charges in its own wallet and confirms the spin with the amount it charged, or cancels it with a message for the viewer.
3. The vendor does not refund. Refunds, promotions and complaints are the platform's, in its own wallet. A prize the model will not perform is closed as `unfulfilled`.
4. Stream events reach the widget over the server's WebSocket. Signed, retried webhooks notify the platform. Browser `wheel:spin` events are presentation hints only.
5. Host an HTTPS widget origin with an explicit platform allowlist for framing, CORS and postMessage. Third-party storage must not be required for identity or payment. Configure content security policy and iframe policies for the actual host.
6. Operator and management screens become the Platform Control Panel, which is not in MVP (G5, feature [`specs/operations`](../specs/operations/design.md)).

Management can be hosted separately once API authentication replaces shared local storage. In this prototype its separate route uses the same origin to demonstrate synchronization. Operator overlay must be placed in a private streaming workspace and excluded from broadcast capture.

## Verification

`shared/store.test.mjs` exercises transaction serialization, duplicate requests, balance checks, pause, refund idempotency, immutable price versions and reporting definitions using Node's built-in test runner:

```sh
node --test experience/shared/store.test.mjs
```

## Operator editing

Open **Edit wheel options** in the operator panel. Operators set aggregate markup and each action’s direct-purchase price, name, short label and colour. They can add/remove actions (1–11 plus no prize). Chances are read-only, automatically calculated and enforced by the store on save; caller-supplied weights are ignored. The preview shows the automatically calculated spin price, average reward value and effective markup. No-prize labels and colour can be customized, but its price is always zero. Cash/token payouts are not supported. These inputs describe direct-purchase prices; this demo does not implement a direct-purchase checkout.

Saving creates a new version and fairness epoch. Old spin records include immutable menu snapshots. A pending animation keeps its original options; the next spin uses the saved menu. A stale editor must reload before saving if another view changed the wheel. Management reflects the active menu and retains removed outcomes in historical distributions. The player balance is visible beside the controls and updates after spins, top-ups and refunds.


## Existing API specification

The upstream [`api/README.md`](../api/README.md) and OpenAPI document describe a server reserve/commit flow, signed webhooks, widget tokens and WebSocket updates. This prototype does not call those endpoints or claim to implement their guarantees. Its single local atomic spin transaction stands in for that flow. Production integration must reconcile the new automatic inverse-price inputs (direct prices + overhead, derived price/ppm) with API wheel versions; preserve server-issued price validity, idempotency and payment reservation semantics; and replace local seed storage with server ownership. No secrets belong in the embed.

## Wheel skins and sound

The platform picks one skin for its whole site with an embed attribute:

```html
<script src="/experience/embed/wheel.js" defer data-wheel-skin="neon"></script>
```

- `velvet` (default): deep wine, ochre, moss, plum and petrol sectors with rounded corners on a dark plate; confetti for a prize.
- `neon`: dark sectors with pink and violet neon lines; 32 lights on a fixed rim. They breathe at rest, chase the wheel while it turns, blink for a prize, sweep round for the jackpot and dim for no prize.

Unknown values fall back to `velvet`. Viewers do not choose a skin; the local demo's Details has a Бархат/Неон switch for comparison only. Skins live in `player/skins.js` as data plus drawing; prizes, chances and the drawn result never depend on them. Sector labels carry no icons, because prizes differ per model. Up to 12 sectors, labels run across the sector and are upright when it stops under the pointer; with more, they run along the radius. One font size for the whole wheel; a name that still does not fit is shortened with an ellipsis and shown in full on the result card. The server marks the jackpot with `role` in `GET /wheels/{id}/public`.

The wheel is drawn once per state, size or skin change and rotated with CSS while spinning. `player/spin-motion.js` plans each spin: a short wind-up, then an ease-out that always stops at the centre of the drawn sector, with the last sector boundary passing at least half a second before the stop. After landing the drawn sector stays bright and the others dim; the result card appears 0.9 s later.

Sound is synthesised with Web Audio in `player/spin-sound.js`, with no audio files, and is on by default; the **Звук** button remembers the viewer's choice. Every click of a spin is scheduled on the audio clock from the same plan, so the rhythm stays even when frames drop. Each skin has its own voice: velvet — soft rubbery clicks, a double bounce on stopping and an E major bell chord; neon — short electric blips, a low thud and an Emaj7 synth chord. The jackpot adds a note on top; no prize is one quiet note. In Safari the audio session is `ambient`: it mixes with the stream and stays silent when the iPhone is in silent mode. Hiding the tab stops scheduled sounds.

`?spin=skip` on the player URL is a test switch: the wheel jumps to the drawn sector and plays the landing sound. The embed never sets it. `/experience/demos/wheel-styles/` keeps the design exploration with all candidate skins and sounds.

## Automatic website colors

The embed detects the host site's colors and uses them for the launcher button; the wheel itself uses the platform's skin:

```html
<script src="/experience/embed/wheel.js" defer></script>
```

It composites CSS background colors beneath the overlay and looks for brand variables
(`--accent-color`, `--brand-color`, `--color-primary`, `--primary-color`, `--accent`, `--primary`).
If none exist, it checks up to 64 links/buttons for a visible colored control. A neutral palette
is used when no accent can be identified. Only `{background, accent}` hex colors are sent to
the player; it does not send page content, capture screenshots, or inspect images/video.
The overlay stays transparent. The launcher button adapts to the site; the wheel, balance
and details keep the skin's colours.

Attribute/DOM changes, loaded stylesheets, scrolling, viewport changes and system light/dark
changes trigger bounded resampling (at most once per 120 ms). Only changed palettes are
posted. For stylesheet changes made directly through CSSOM, explicitly request a refresh:

```js
window.dispatchEvent(new Event('wheel:theme-refresh'));
```

Optional integration overrides accept six-digit hex colors:

```html
<script src="/experience/embed/wheel.js" defer
  data-wheel-accent="#3159cf" data-wheel-background="#f4f6fc"></script>
```

Set `data-wheel-theme="manual"` to disable extraction.

The embed loads `shared/host-theme.js` from its own hosting path as a classic script and
passes a CSP nonce when provided. Allow the widget script origin and player frame origin
in the host's CSP. If the helper is blocked, the existing default wheel remains available.
Cross-origin theming uses an origin/source-checked message handshake, not iframe DOM access.

Try `/experience/demos/themes/` for light blue, dark lavender and warm terracotta websites.
CSS background images, gradients, canvas/video and closed shadow roots are not analyzed;
use overrides when the declared CSS colors do not represent the visible site.

## Supply-demand demo (follow-up to PR #5)

`/demo/` opens the gallery. The new `/experience/demos/supply-demand/` lab compares
seven audience worlds and four policies, plots training demand/return curves, and
replays seed 20000 from the recorded joint-pricing experiment. It fetches a checked-in
JSON file, so it works on GitHub Pages without Python, a server API or a build step.
This is recorded replay plus an offer preview, not browser-side policy training.

“Use this offer in player demo” installs the model's four-action menu and captured
premium/pacing in the shared browser-local ledger. Whole-token rounding is shown
before applying. It creates a new version and preserves balance, existing spins,
pending prizes and historical refunds. Operator edits preserve the applied pacing;
“Restore standard pacing” resets premium to 20% and target wins to 80% while keeping
the current menu and ledger. Merely opening the lab, changing audience, or replaying
never changes demo pricing. No runtime optimizer or simulated action quota is enabled
in the player widget or production server.

To regenerate the compact fixture after rerunning the joint experiment:

```sh
python3 experience/scripts/export-supply-demand.py experiments/return-control/generated/joint-expanded
node --test experience/demos/supply-demand/data.test.mjs experience/shared/store.test.mjs
```

The fixture includes source hashes, training/evaluation summaries, the measured demand
surface and recorded traces. Held-out sensitivity audiences have no training curves;
that absence is shown explicitly. Long-term retention and perceived fairness remain
outside the model, and its high selected premiums are not deployment recommendations.

## Spin controls and reconnects

The hub accepts one spin and holds one optional follow-up. Confirm the next price in the result dialog to start it. Closing the dialog, hiding the player or going offline clears the follow-up. The sound toggle beside Details remembers its setting. Reduced motion skips the rotation.

The default demo stores the debit, draw and receipt in one browser storage write under a Web Lock. For the server-backed player set `data-wheel-id` on the embed script, or open `experience/player/?wheel=WHEEL_ID`. Serve the player and API on the same origin, with an authenticated platform route `GET /widget-token?wheel=…` returning `{"token":"…"}` and the vendor API under `/v1/`. The player checks the displayed terms, allows five seconds for the server to accept the click and saves the request key before sending. After a lost reply, **Проверить** reads the original receipt. The viewer can also see settled spins in Details.

The vendor and wallet each have a local transaction. The mock wallet acknowledges delivery after recording the outcome and reconciles ambiguous replies by spin ID. A spin already accepted while connected can settle after the viewer leaves.
