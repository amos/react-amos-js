# @amos.com/react-amos-js

## 0.20.0

### Minor Changes

- Tell the host page when a confirm failed because the embed token expired (`@amos.com/amos-js` 0.20.0).
  
  - `confirmPayment`, `confirmSetup` and `confirmBitcoinPayment` can resolve `{ status: "failed", error: "token_expired" }`. The customer took longer to pay than the embed token lasts, and the API refused it. Nothing was charged or saved.
  - `isConfirmTokenExpired(result)` detects it. Get a new embed token from your server and confirm again. This is the opposite of a `timeout`, which is uncertain and must not be retried as a new payment.
  - New exports, re-exported from `@amos.com/amos-js`: `CONFIRM_TOKEN_EXPIRED_ERROR`, `ConfirmTokenExpiredError`, `ConfirmTokenExpiredResult`, `isConfirmTokenExpired`.
  
  Embeds that predate it post a bare `{ status: "failed" }` for an expired token, as before.

## 0.19.0

### Minor Changes

- `onLoadError` on `AmosCreditCardPaymentMethodForm`, `AmosBankAccountPaymentMethodForm`, `AmosGooglePayButton` and `AmosApplePayButton`, from `@amos.com/amos-js` 0.19.0 (now pinned exactly).
  
  It is called once if the iframe has not posted `IFRAME_READY` within 15 seconds of mount, usually because `js.amos.com` is blocked on the device or network, so nothing inside the iframe can report it. `IframeLoadErrorEvent` and `IFRAME_LOAD_TIMEOUT_MS` are re-exported. Report the event to your own error tracker and tell the customer the payment fields could not load.
  
  Components without `onLoadError` are unchanged.

## 0.18.0

### Minor Changes

- cc195b2: Wallet setup sheets can show what you will charge. Follows `@amos.com/amos-js` 0.18.0.
  
  - `AmosGooglePayButton` takes `setup={{ recurring: { amount } }}` as well as `setup` (`true`), and `AmosApplePayButton`'s `setup` takes an optional `recurring` (`WalletRecurringCharge`: `amount`, `intervalUnit`, `intervalCount`). The sheet shows it instead of $0.00. It only changes what the sheet shows: nothing is charged and nothing is scheduled. Embeds that predate it ignore it and show $0.00.
  - The Apple Pay waiting overlay on a button that saves the card talks about saving the card, not a payment.
  - README: inline props are fine. Values are compared by content before anything is sent to the iframe, so memoizing `appearance`, `buttonProps` or `setup` isn't needed.

## 0.17.0

### Minor Changes

- 922bc3f: Save an Apple Pay or Google Pay card without charging it. Follows `@amos.com/amos-js` 0.17.0.
  
  - `AmosGooglePayButton` and `AmosApplePayButton` take `setup` and `onSetup` in place of `amount` and `onConfirm`. The sheet shows no final amount. `onSetup({ customerCreateAttributes, confirmSetup })` is where you create a setup intent on your server and `return confirmSetup(token)`.
  - Google Pay: `setup` (`true`). The sheet only offers cards saved to the payer's Google Account, because a card that exists only on a device can't be charged again later.
  - Apple Pay: `setup={{ paymentDescription, managementURL }}` (`ApplePaySetupOptions`). Apple requires both: the description is shown in the sheet, and the `https` management URL is where the payer updates or removes the saved payment method. Needs iOS 16 or macOS 13; the button does not appear on older devices.
  - A button takes one pair or the other; TypeScript rejects a mix. Switching a rendered button between charging and saving remounts its iframe.
  
  Buttons rendered with `amount` and `onConfirm` are unchanged.

## 0.16.0

### Minor Changes

- Bitcoin checkout, on `@amos.com/amos-js` 0.16.0.
  
  - `AmosBitcoinCheckout` renders an iframe that shows a QR code the payer scans with a bitcoin wallet. `onCheckoutStarted({ expiresAt })` is called when the QR code is on screen.
  - `confirmBitcoinPayment({ iframeRef, token })` starts the checkout and resolves when the payment arrives (`succeeded`), when the QR code expires unpaid (`failed` with `error: "expired"`), or when the checkout could not start (`failed`). Unlike `confirmPayment`, it stays pending while the payer pays, which can take minutes.
  
  The bitcoin iframe is not available in every environment yet. Until it is, the mounted frame does not load.

## 0.15.0

### Minor Changes

- Uses `@amos.com/amos-js` 0.15.0.
  
  - **Breaking:** `getOnboardingFormSrc` is no longer re-exported, because the SDK no longer exports it. An iframe built from that address could not work; use `AmosOnboarding`.
  - `AmosOnboarding`: `onApplicationCreated` is called once when two create requests overlap, the application is no longer read twice on some loads, and the loading skeleton no longer shows an EIN field.

## 0.14.1

### Patch Changes

- c57b0c7: - Every component now passes on only the props whose identity changed since the last render. Before, changing any one prop (a new inline callback, for example) re-sent all of them, so the iframe re-applied `appearance` and overwrote fields the customer had edited with `defaultValues` on each host re-render. Nothing is sent when no prop changed, and nothing extra is sent right after mounting.
  - `AmosCreditCardPaymentMethodForm`: the default `additionalFields` is one constant instead of a new object per render.
  - Component props are now derived from the `@amos.com/amos-js` option types instead of being declared again, so the two cannot drift. No prop was removed or renamed. `onCardBrandChanged` is typed with `PaymentMethodFormCardBrandChangeEvent`, and the wallet buttons' `onConfirm` with the SDK's own signature; both are the same shapes as before.
  - README: the appearance reference (fonts, rules, label placement, theme variables) now links to the `@amos.com/amos-js` README instead of repeating it.
  
  Behaviour note (every SDK version)
  
  - The Amos iframe no longer links a `fonts[].cssSrc` stylesheet. It fetches it and uses only its `@font-face` rules; `@import` and all other rules are ignored. The stylesheet's host must send `Access-Control-Allow-Origin` (Google Fonts does), otherwise the form keeps its fallback font. This is a change in the iframe, so it applies to every SDK version, not only this release.
  
  Dependencies
  
  - Uses `@amos.com/amos-js` 0.14.1, and takes the two skeleton helpers it needs from `@amos.com/amos-js/internal` instead of the deprecated root exports.

## 0.14.0

### Minor Changes

- `<AmosOnboarding>`: `appearance` is now an `OnboardingAppearance`, the payment forms' appearance API with the application form's own parts. `rules` takes every `AppearanceRuleSelector` plus `.Heading`, `.SectionTitle`, `.Hint`, `.Button` (with `:hover`, `:focus`, `:disabled`, and the `--primary`, `--secondary` and `--ghost` variants), `.Link`, `.Block`, `.PickerItem` (and `--selected`), `.Checkbox` (and `--checked`), `.CheckboxLabel`, `.Notice` (and `--error`, `--warning`, `--success`) and `.Badge`. `themeVariables` gains `--success` and `--warning` for status colors. An `Appearance` is still accepted; there is no `labels` (labels are always above the field). Re-exports the `OnboardingAppearance`, `OnboardingAppearanceRuleSelector` and `OnboardingThemeVariable` types. Requires `@amos.com/amos-js` 0.14.0.

## 0.13.5

### Patch Changes

- `<AmosOnboarding>`: Plaid Link opens on your page when the applicant links the payout bank account or a principal verifies their identity. Nothing to wire up, but your page's CSP has to allow Plaid as it does for `<AmosBankAccountPaymentMethodForm>`. Requires `@amos.com/amos-js` 0.13.5.

## 0.13.4

### Patch Changes

- Refactor

## 0.13.3

### Patch Changes

- `<AmosOnboarding>`: the survey step's answers are now saved to the application on Amos (`application_survey`) like every other step, so the form no longer hands them to your page. Removes the `onSurveyCompleted` prop; read the answers with the API instead. The `organization` argument to `createApplication` no longer has `religiousAffiliation`. Requires `@amos.com/amos-js` 0.13.3.

## 0.13.2

### Patch Changes

- `<AmosOnboarding>`: a new application opens on a start screen (legal name, DBA, organization type and sub-category), and a survey step comes before review. `createApplication` now receives only the legal name and type, so no tax ID passes through your page, and a second argument, `organization`. Adds the `onSurveyCompleted` prop for the survey's answers, which Amos does not store. Requires `@amos.com/amos-js` 0.13.2.

## 0.13.1

### Patch Changes

- Add `<AmosOnboarding>` and `refreshOnboarding`, wrapping amos-js `mountAmosOnboarding`: the whole legal entity application in one component.

## 0.13.0

### Minor Changes

- 1b4ffe1: `AmosExternalBankAccountForm` requires `getEmbedToken(intentId)`, which mints
  the embed token the iframe reads the intent and mints its Plaid Link token
  with. Changing it updates the form in place instead of remounting it.

## 0.12.1

### Patch Changes

- 58e404c: Add `AmosExternalBankAccountForm`, `confirmExternalBankAccount`, and `refreshExternalBankAccount` for linking a bank account to pay out to through an external bank account intent. The component runs Plaid Link on the host page for both the first link and micro-deposit codes. Follows `@amos.com/amos-js` 0.12.1.

## 0.12.0

### Minor Changes

- def5375: Follow `@amos.com/amos-js` 0.12.0: adds `openPlaidPopupLink` (a regular Plaid Link session for update-mode tokens, e.g. micro-deposit code re-entry, which Embedded Institution Search cannot open) plus the `ExternalBankAccount*` message/result types. Both are re-exported from `@amos.com/react-amos-js`; component props and behaviour are unchanged.

## 0.11.30

### Patch Changes

- Follow `@amos.com/amos-js` 0.11.33: `defaultValues` uses `accountHolderName` and `cardholderName` instead of `name`. Billing address also includes `name`, `email`, and `phone`.

## 0.11.29

### Patch Changes

- Follow `@amos.com/amos-js` 0.11.31: keep the host skeleton up until the postMessage handshake starts, then reveal it when appearance acks or 1.5s after `IFRAME_READY`.

## 0.11.28

### Patch Changes

- Follow `@amos.com/amos-js` 0.11.30: sandbox payment iframes, and keep an explicit pixel width and height so WebKit lays them out. Host `sandbox`, `width`, and `height` props are ignored.

## 0.11.27

### Patch Changes

- Follow `@amos.com/amos-js` 0.11.29: copy `amosDebug=1` from the host page onto the payment iframe URL.

## 0.11.26

### Patch Changes

- Follow `@amos.com/amos-js` 0.11.28: keep the payment iframe at opacity 1 under an opaque skeleton, and reveal it 1.5s after mount if appearance never acks.

## 0.11.25

### Patch Changes

- Follow `@amos.com/amos-js` 0.11.27: keep the payment iframe at opacity 0 and its default pixel height while the skeleton shows, and reveal it 1.5s after mount if appearance never acks.

## 0.11.24

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.11.23

### Patch Changes

- Follow `@amos.com/amos-js` 0.11.25: the connected Plaid account is a bordered row with an outline Disconnect button. Host call sites are unchanged. No new appearance variables or rules.

## 0.11.22

### Patch Changes

- 7605b4b: Follow `@amos.com/amos-js` 0.11.23: cover the payment iframe with the skeleton instead of hiding it, so WebKit runs embed JS, and match embed messages by origin and iframe name when `contentWindow` identity changes.
- Add onPostalCodeChange to the credit-card and bank-account forms so hosts can react when the customer commits or clears a billing postal code.

## 0.11.21

### Patch Changes

- Update @amos.com/amos-js and @amos.com/node

## 0.11.20

### Patch Changes

- Remove deprecated wallet contact fields

## 0.11.19

### Patch Changes

- Wallet `onConfirm` receives `WalletCustomerCreateAttributes`. Name, email, and billing are always collected; `phoneRequired` / `shippingAddressRequired` default to false.

## 0.11.18

### Patch Changes

- Keep Plaid after requireAchVerification toggle

## 0.11.17

### Patch Changes

- Add Plaid skeleton

## 0.11.15

### Patch Changes

- Distinguish timeout from decline

## 0.11.14

### Patch Changes

- Autoreload, appearance font and rules

## 0.11.13

### Patch Changes

- Prevent 307s and force iframe reload if needed

## 0.11.11

### Patch Changes

- Support older browsers

## 0.11.10

### Patch Changes

- Follow `@amos.com/amos-js` `0.11.12`: payment iframes load from `https://js.amos.com` / `https://js-sandbox.amos.com`. Add those origins to CSP `frame-src` and `Permissions-Policy payment=` before upgrading.

## 0.11.9

### Patch Changes

- Keep Apple Pay waiting until confirm

## 0.11.8

### Patch Changes

- Add `onEscapeKeyPressed` to card and bank form components so hosts that render the iframe in a modal can close it when Escape is pressed inside the iframe.
- Propagate escape key press

## 0.11.7

### Patch Changes

- Propagate form submit

## 0.11.6

### Patch Changes

- Bump @amos.com/node

## 0.11.5

### Patch Changes

- Populate and focus form fields

## 0.11.4

### Patch Changes

- Restore intent responses

## 0.11.3

### Patch Changes

- Use embedded Plaid

## 0.11.2

### Patch Changes

- Remove deprecated code

## 0.11.1

### Patch Changes

- Handle sync authorization

## 0.10.6

### Patch Changes

- Improve postMessage flow

## 0.10.5

### Patch Changes

- Update @amos.com/amos-js

## 0.10.2

### Patch Changes

- Handle render token verification settings

## 0.10.1

### Patch Changes

- Require amount for bank account form

## 0.10.0

### Minor Changes

- Add onCardBrandChanged to AmosCreditCardPaymentMethodForm for host-side card brand updates.

## 0.9.17

### Patch Changes

- Support Plaid

## 0.9.16

### Patch Changes

- Add Google Pay/Apple Pay skeleton

## 0.9.15

### Patch Changes

- Improve comments

## 0.9.14

### Patch Changes

- Breaking API changes

## 0.9.13

### Patch Changes

- Add appearance variables

## 0.9.12

### Patch Changes

- Styling improvements

## 0.9.11

### Patch Changes

- Add form skeleton

## 0.9.10

### Patch Changes

- Add onValidityChange

## 0.9.9

### Patch Changes

- Forward props to Apple Pay and Google Pay

## 0.9.8

### Patch Changes

- Add appearance variables

## 0.9.7

### Patch Changes

- Add appearance variables

## 0.9.6

### Patch Changes

- Add resetForm API
- Update @amos.com/amos-js to 0.9.6. Move @amos.com/node to peer dependency. Add `resetForm` React wrapper.

## 0.9.5

### Patch Changes

- Fix SVG

## 0.9.4

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.9.3

### Patch Changes

- Refactor confirm flow

## 0.9.2

### Patch Changes

- Update @amos.com/amos-js for `incomplete.reason` and listener hardening.

## 0.9.1

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.9.0

### Minor Changes

- Replace confirmation success/failure props with a single `onResult` callback (see `@amos.com/amos-js`).

## 0.7.2

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.7.1

### Patch Changes

- Show Apple Pay overlay

## 0.7.0

### Minor Changes

- Drop Apple Pay iframe expand/collapse docs and `hasNativeApplePaySession` re-export. QR handoff opens in a popup from the embed.

## 0.6.1

### Patch Changes

- Update @amos.com/amos-js for Apple Pay native `ApplePaySession` detection (`UPDATE_NATIVE_APPLE_PAY_SESSION` / `hasNativeApplePaySession`). Expand/collapse for Chrome QR handoff still handled automatically by `AmosApplePayButton`.

## 0.6.0

### Minor Changes

- Re-export @amos.com/amos-js Apple Pay EXPAND_IFRAME / COLLAPSE_IFRAME message types so embed can request a full-viewport iframe overlay while keeping the session on Amos domains.

## 0.5.0

### Minor Changes

- Add AmosApplePayButton for Apple Pay express checkout

## 0.4.1

### Patch Changes

- Restrict `billingAddressRequirement` to `"country" | "full"` (removed `"postalCode"` and `"postalCodeAndCountry"`). Default is now `"country"`. Postal / ZIP is collected only for Canada, Puerto Rico, the United Kingdom, and the United States (labeled ZIP for US).

## 0.4.0

### Minor Changes

- Support billingAddressRequirement option

## 0.3.22

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.21

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.20

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.19

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.18

### Patch Changes

- Update README

## 0.3.17

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.16

### Patch Changes

- Update README and package-lock.json

## 0.3.15

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js and clean up types

## 0.3.14

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.13

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.12

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.11

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.10

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.9

### Patch Changes

- Bump @amos.com/node and @amos.com/amos-js dependencies.

## 0.3.8

### Patch Changes

- Bump @amos.com/node and @amos.com/amos-js dependencies.

## 0.3.7

### Patch Changes

- Bump @amos.com/node and @amos.com/amos-js dependencies.

## 0.3.6

### Patch Changes

- Bump @amos.com/node and @amos.com/amos-js dependencies.

## 0.3.5

### Patch Changes

- Bump @amos.com/node and @amos.com/amos-js dependencies.

## 0.3.4

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.3

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.2

### Patch Changes

- Update @amos.com/node and @amos.com/amos-js

## 0.3.1

### Patch Changes

- Update README

## 0.3.0

### Minor Changes

- Support label placement configuration

## 0.2.0

### Minor Changes

- a55cdf0: Add css variables for appearance API

## 0.1.2

### Patch Changes

- Update README

## 0.1.1

### Patch Changes

- Update README
