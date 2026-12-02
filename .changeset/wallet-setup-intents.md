---
"@amos.com/react-amos-js": minor
---

Save an Apple Pay or Google Pay card without charging it. Follows `@amos.com/amos-js` 0.17.0.

- `AmosGooglePayButton` and `AmosApplePayButton` take `setup` and `onSetup` in place of `amount` and `onConfirm`. The sheet shows no final amount. `onSetup({ customerCreateAttributes, confirmSetup })` is where you create a setup intent on your server and `return confirmSetup(token)`.
- Google Pay: `setup` (`true`). The sheet only offers cards saved to the payer's Google Account, because a card that exists only on a device can't be charged again later.
- Apple Pay: `setup={{ paymentDescription, managementURL }}` (`ApplePaySetupOptions`). Apple requires both: the description is shown in the sheet, and the `https` management URL is where the payer updates or removes the saved payment method. Needs iOS 16 or macOS 13; the button does not appear on older devices.
- A button takes one pair or the other; TypeScript rejects a mix. Switching a rendered button between charging and saving remounts its iframe.

Buttons rendered with `amount` and `onConfirm` are unchanged.
