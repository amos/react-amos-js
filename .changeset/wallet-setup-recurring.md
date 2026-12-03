---
"@amos.com/react-amos-js": minor
---

Wallet setup sheets can show what you will charge. Follows `@amos.com/amos-js` 0.18.0.

- `AmosGooglePayButton` takes `setup={{ recurring: { amount } }}` as well as `setup` (`true`), and `AmosApplePayButton`'s `setup` takes an optional `recurring` (`WalletRecurringCharge`: `amount`, `intervalUnit`, `intervalCount`). The sheet shows it instead of $0.00. It only changes what the sheet shows: nothing is charged and nothing is scheduled. Embeds that predate it ignore it and show $0.00.
- The Apple Pay waiting overlay on a button that saves the card talks about saving the card, not a payment.
- README: inline props are fine. Values are compared by content before anything is sent to the iframe, so memoizing `appearance`, `buttonProps` or `setup` isn't needed.
