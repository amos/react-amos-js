# Amos React SDK

`@amos.com/react-amos-js` is the React SDK for embedding Amos payment methods (credit card, bank account, Google Pay, Apple Pay) into your React app via secure iframes.

It is a thin wrapper around [`@amos.com/amos-js`](../amos-js) that adapts the framework-agnostic iframe controller to idiomatic React components and hooks.

## Installation

```bash
npm install @amos.com/react-amos-js @amos.com/node
```

`@amos.com/node` is a **peer dependency** (requires `>=0.1.80`). Install it in your app for OpenAPI schema types (for example `components["schemas"]["CreatePaymentIntentInput"]`) used in the examples below, and for your server-side Amos API client. React (`^17`, `^18`, or `^19`) is also a peer dependency.

## What it gives you

- React components for the iframe payment method forms: `AmosCreditCardPaymentMethodForm`, `AmosBankAccountPaymentMethodForm`, `AmosGooglePayButton`, `AmosApplePayButton`, `AmosBitcoinCheckout`.
- `AmosExternalBankAccountForm` (link a bank account to pay out to) and `AmosOnboarding` (the legal entity application), with `confirmExternalBankAccount`, `refreshExternalBankAccount` and `refreshOnboarding`.
- React-flavoured iframe message helpers that accept a React `ref`: `validateForm({ iframeRef })`, `confirmPayment({ iframeRef, token })`, `confirmSetup({ iframeRef, token })`, `confirmBitcoinPayment({ iframeRef, token })`, `resetForm({ iframeRef })`, `focusField({ iframeRef, field })`.
- Re-exports of the `@amos.com/amos-js` helpers and types that come up in client code: `createMessage`, `decodeJwt`, `getEmbedOrigin`, `formatGooglePayPaymentData`, `resetForm`, `focusField`, `openPlaidPopupLink`, `plaidAccountIdFromMetadata`, `ConfirmPaymentResult`, `ConfirmSetupResult`, `FormattedGooglePayPaymentData`, `WalletCustomerCreateAttributes`, `WalletPostalAddress`, `WalletContactRequirements`, `Appearance`, `OnboardingAppearance`, `FontSource`, `AppearanceRuleSelector`, `Message`, `PaymentMethodFormDefaultValues`, `PaymentMethodFormField`, `ExternalBankAccountConfirmResult`, `ExternalBankAccountScreen`, etc.

> **Note:** `@amos.com/react-amos-js` is the client-side half of the Amos integration. For end-to-end payment processing you also need `@amos.com/node` on your server (creating payment intents, handling webhooks, etc.). The same `@amos.com/node` package is listed as a peer dependency so you can import its OpenAPI types in client-side TypeScript code.

## Requirements

```
1. Render token (created on dashboard.amos.com, safe to expose to clients)
2. Amos API key (created on dashboard.amos.com, do not expose this to clients)
3. Amos account ID (provided once your application has been approved)
```

The render token configures the iframe's allowed origin(s), allowed payment methods, accepted billing countries or US states, and the range of valid payment amounts. These settings come from the render template and are embedded in the token JWT (`RenderTokenJwt`); billing geography is controlled by `billing_address_options` (`allowed_countries` for international templates, `allowed_states` for US-only). If the render token does not allow an origin, the iframe will not render. Similarly, components corresponding to different payment method types will not render if not allowed by the render token, and billing addresses outside the configured countries or states will be rejected.

> **Note**: The render token also determines the environment (`production` or `sandbox`). Render tokens created on `dashboard.amos.com` have a `production` environment. Render tokens created on `dashboard-sandbox.amos.com` have a `sandbox` environment. Similarly, API keys can only access the environment that they were created in.

## Understanding the flow for creating and confirming payment intents

### Credit Card & Bank Account

The following flow is for credit card and bank account payment method types only.

1. **Set up prerequisites**: create a `renderToken` (safe for client), and keep `apiKey` and `accountId` server-side only.
2. **Render your checkout UI** with one of the payment method components (e.g. `AmosCreditCardPaymentMethodForm`) **inside a host `<form>`**. Card and bank forms show a field-shaped skeleton immediately (sized from `appearance`, `additionalFields`, and `billingAddressRequirement`); Google Pay and Apple Pay paint a button-shaped skeleton in the parent document on first render so the 48px slot is reserved before the iframe loads. Enter in the iframe submits that enclosing form (PCI-safe; no field values). No-op without a host form, or while Plaid Embedded Institution Search is showing.
3. **User clicks "Pay now" or presses Enter in the iframe**: call `validateForm({ iframeRef })`, which returns `Promise<true>` if the embedded form is valid and `Promise<false>` otherwise.
4. **Create payment intent on your server**: use your server-side Amos client to call `POST /payment_intents`. You may also associate this payment intent with a new or existing customer via `POST /customers`. This must be server-side because it uses your private API key.
5. **Return the payment intent token to the browser**: your backend responds with the embed token (`components["schemas"]["EmbedToken"]`) needed for confirmation.
6. **Confirm the payment intent from the client**: `await confirmPayment({ iframeRef, token })`. It resolves `{ status: "succeeded", paymentIntent }`, `{ status: "failed", paymentIntent? }` on decline, or `{ status: "failed", error: "timeout" }` if the iframe does not respond within 15 seconds (`isConfirmTimeout(result)`). If the customer took longer to pay than the embed token lasts, it resolves `{ status: "failed", error: "token_expired" }` (`isConfirmTokenExpired(result)`): nothing was charged, so get a new embed token from your server and call `confirmPayment` again.
7. **Handle UX**: show the user a "processing" state while awaiting `confirmPayment`. Do not treat `{ status: "succeeded" }` as settlement proof — verify payment success on your backend via webhooks. Recoverable field errors stay in the iframe; a processor decline still resolves `{ status: "failed" }` (with `paymentIntent` when the confirm API returned a body — inspect `paymentIntent.state`). A timeout is **not** a decline — the charge may still settle; do not retry as a new payment.

### Google Pay & Apple Pay

Google Pay and Apple Pay are forms of express checkout. Their buttons are alternatives to the "Pay now" button in your payment forms. Users can make a payment with either flow.

The key differences between the express and non-express payment flows are:

- The express payment method components accept `onConfirm`. Create a payment intent, then `await confirmPayment(token)`.
- You do not call `validateForm` in an express flow.
- You call `confirmPayment` inside `onConfirm` (the SDK does not auto-confirm).

### Bitcoin

Bitcoin is paid from the payer's own wallet, so the result arrives minutes after the confirm, not inside it.

1. Render `AmosBitcoinCheckout`. It shows a short notice.
2. When the payer submits your form, create a USD payment intent on your server and pass the embed token to `confirmBitcoinPayment({ iframeRef, token })` straight away. The token lasts 10 seconds.
3. The iframe shows a QR code and `onCheckoutStarted({ expiresAt })` is called. Show a waiting state on your page.
4. The Promise resolves `{ status: "succeeded", paymentIntent }` when the payment arrives, or `{ status: "failed", error: "expired" }` when the QR code expires unpaid. After an expiry, create a new payment intent and call `confirmBitcoinPayment` again.

```tsx
import {
  AmosBitcoinCheckout,
  confirmBitcoinPayment,
  isConfirmTimeout,
} from "@amos.com/react-amos-js";
import { useRef, useState } from "react";

function BitcoinPayment({ renderToken }: { renderToken: string }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [waiting, setWaiting] = useState(false);

  async function pay() {
    const { token } = await createPaymentIntentOnYourServer();
    const result = await confirmBitcoinPayment({ iframeRef, token });
    setWaiting(false);

    if (result.status === "succeeded") {
      showThankYou();
    } else if (isConfirmTimeout(result)) {
      // Uncertain: the payer may still pay. Check the intent on your server.
    } else if ("error" in result && result.error === "expired") {
      // Offer to try again with a new payment intent.
    }
  }

  return (
    <>
      <AmosBitcoinCheckout
        ref={iframeRef}
        renderToken={renderToken}
        onCheckoutStarted={() => setWaiting(true)}
      />
      <button type="button" onClick={pay} disabled={waiting}>
        {waiting ? "Waiting for payment" : "Pay with bitcoin"}
      </button>
    </>
  );
}
```

A payer can still pay after your page stopped waiting, for example after they closed the tab. Record the payment on your server from the `payment_intent.succeeded` webhook or by retrieving the intent. Bitcoin payments are USD only, one-time only, and the payment method cannot be saved or used for a setup intent.

## Understanding the flow for creating and confirming setup intents

Setup intents are used to save payment methods for future use (e.g. recurring payments, subscriptions) without charging the customer immediately. The flow is identical to a payment intent, except:

- On the server, call `POST /setup_intents` instead of `POST /payment_intents`. Setup intents are organization-scoped (`X-Account-Id` is ignored if sent). The embed JWT carries `organization_id` + `setup_intent_id` (`account_id` is null). Payment-intent tokens remain account-scoped (`account_id` + `payment_intent_id`).
- On the client, `await confirmSetup({ iframeRef, token })` instead of `confirmPayment({ iframeRef, token })`. `confirmSetup` reads `setup_intent_id` from the JWT; it does not need `account_id`.
- Both resolve with a status and the matching intent object when the confirm API returned a body (`ConfirmPaymentResult` / `ConfirmSetupResult`).

The same `AmosCreditCardPaymentMethodForm` / `AmosBankAccountPaymentMethodForm` components support both payment intents and setup intents — they are differentiated by which confirmation function you call. `AmosGooglePayButton` and `AmosApplePayButton` are different: a wallet has to be asked up front for a card that can be saved, so you render the button with `setup` and `onSetup` (see "Saving a wallet card without charging it"). For bank setup, pass `intent="setup"` so Plaid is always shown (unless the render token disables verification).

## Understanding PCI DSS compliance requirements

The flows above are designed so your systems and any third-party servers you control do not handle card or bank account data in either raw or encrypted form.

Why this matters:

- The payment method UI is rendered inside Amos-hosted iframes, so sensitive input fields are not part of your DOM.
- Raw payment details are submitted from the iframe directly to Amos-controlled infrastructure.
- Your backend only creates payment intents (or setup intents) and returns a short-lived token used to continue the iframe flow.
- `confirmPayment` / `confirmSetup` send the token back to the iframe to complete confirmation; they do not pass full payment method payloads through your app server.
- In express flows (Google Pay / Apple Pay), the iframe handles payment data exchange and calls `onConfirm` so your server can create a payment intent token, then you `await confirmPayment(token)`.

In short, your app orchestrates the payment flow, while sensitive payment data stays within Amos-controlled components and APIs.

## Appearance

Card and bank components accept an optional `appearance` prop that controls the look of the iframe UI, as does `AmosExternalBankAccountForm`; `AmosOnboarding` takes a superset (see [Application form](#application-form)). It contains a `themeVariables` object whose keys are CSS custom-property names and whose values are strings, an optional `labels` setting for field label placement, and optional `fonts` to load webfonts inside the iframe. You can update this prop after page load to update the iframe appearance. Wallet buttons do not take `appearance`.

```tsx
<AmosCreditCardPaymentMethodForm
  renderToken="..."
  appearance={{
    labels: "floating",
    fonts: [
      { cssSrc: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500&display=swap" },
    ],
    themeVariables: {
      "--primary": "oklch(0.5 0.2 240)",
      "--radius": "0.25rem",
      "--font-family": "Inter, ui-sans-serif, system-ui, sans-serif",
    },
  }}
/>
```

`appearance` is the same object the JavaScript SDK takes (the `Appearance` type, re-exported here), so its reference lives in one place: the [`@amos.com/amos-js` README](https://www.npmjs.com/package/@amos.com/amos-js#appearance). It covers:

- [Fonts](https://www.npmjs.com/package/@amos.com/amos-js#fonts): `cssSrc` and custom `@font-face` sources, and the Inter default.
- [Rules](https://www.npmjs.com/package/@amos.com/amos-js#rules): the selectors (`.Input`, `.Label`, `.Error`, …) and the allowed properties.
- [Label placement](https://www.npmjs.com/package/@amos.com/amos-js#label-placement): `above`, `floating` or `placeholder`.
- [Available theme variables](https://www.npmjs.com/package/@amos.com/amos-js#available-theme-variables): every variable and its default.
- [Application form](https://www.npmjs.com/package/@amos.com/amos-js#application-form): the extra selectors and variables `AmosOnboarding` takes.

What to know when passing it as a prop:

- `themeVariables`, `fonts` and `rules` each use a **replace** model: a new value replaces the whole set, and leaving a key out keeps the previous one.
- Changing the prop restyles the mounted form; it does not remount it.
- Inline objects are fine. Each component hands the mounted iframe only the props whose identity changed, and `@amos.com/amos-js` compares those by value before posting, so an inline `appearance={{ … }}` with the same contents sends nothing.
- A `cssSrc` stylesheet is fetched by the iframe, which uses only its `@font-face` rules; `@import` and every other rule are ignored. The stylesheet's host must send `Access-Control-Allow-Origin` (Google Fonts does); without it the form keeps its fallback font.

### Application form

`<AmosOnboarding>` takes the same `appearance` (type `OnboardingAppearance`), so one object can style your payment forms and the application form. Its labels are always above the field, so there is no `labels`.

```tsx
<AmosOnboarding
  renderToken={renderToken}
  getEmbedToken={getEmbedToken}
  appearance={{
    themeVariables: {
      "--primary": "oklch(0.5 0.2 240)",
      "--radius": "0.25rem",
      "--success": "oklch(0.6 0.15 150)",
    },
    rules: {
      ".Input": { borderRadius: "0" },
      ".Heading": { fontFamily: "Source Serif 4, ui-serif, serif" },
      ".Button": { borderRadius: "999px" },
      ".Button--primary": { backgroundColor: "var(--primary)" },
      ".Notice--warning": { borderColor: "var(--warning)" },
    },
  }}
/>
```

## Examples

### Rendering the credit card inputs within your custom form

Wrap the component in a host `<form>`. Enter in the iframe submits it (same as Stripe Elements). The parent cannot listen for that key itself because the iframe is cross-origin. If you render the iframe inside a modal, pass `onEscapeKeyPressed` to close it — Escape inside the iframe is likewise invisible to the parent.

```tsx
import { useRef, useState } from "react";
import {
  AmosCreditCardPaymentMethodForm,
  confirmPayment,
  validateForm,
} from "@amos.com/react-amos-js";
import type { components } from "@amos.com/node";

function CheckoutForm() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isValid, setIsValid] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    setIsProcessing(true);
    setError(null);

    try {
      const isValid = await validateForm({ iframeRef });

      if (!isValid) {
        setError("Please complete the card form before continuing.");
        return;
      }

      const paymentIntentCreateAttributes: components["schemas"]["CreatePaymentIntentInput"] =
        {
          amount: 5000, // $50.00 in cents
          capture_method: "automatic",
        };

      const response = await fetch("/api/payment-intents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: { email: "customer@example.com" },
          paymentIntent: paymentIntentCreateAttributes,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to create payment intent.");
      }

      const { token } = await response.json();
      const result = await confirmPayment({ iframeRef, token });
      if (result.status !== "succeeded") {
        setError("Payment failed. Please try again.");
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unknown error");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <AmosCreditCardPaymentMethodForm
        ref={iframeRef}
        renderToken="the-render-token-that-you-created-on-dashboard.amos.com"
        additionalFields={{ cardholderName: true }}
        defaultValues={{
          cardholderName: "Jane Doe",
          billingAddress: {
            line1: "354 Oyster Point Blvd",
            city: "South San Francisco",
            state: "CA",
            postalCode: "94080",
            country: "US",
          },
        }}
        onValidityChange={({ isValid }) => setIsValid(isValid)}
      />
      {error ? <p>{error}</p> : null}
      <button type="submit" disabled={!isValid || isProcessing}>
        {isProcessing ? "Processing..." : "Pay Now"}
      </button>
    </form>
  );
}
```

### Rendering Google Pay and Apple Pay within your checkout flow

```tsx
import { useState } from "react";
import {
  AmosApplePayButton,
  AmosGooglePayButton,
  type ConfirmPaymentResult,
  type WalletCustomerCreateAttributes,
} from "@amos.com/react-amos-js";
import type { components } from "@amos.com/node";

async function createPaymentIntentToken({
  paymentIntentCreateAttributes,
  customerCreateAttributes,
}: {
  paymentIntentCreateAttributes: components["schemas"]["CreatePaymentIntentInput"];
  customerCreateAttributes: WalletCustomerCreateAttributes;
}): Promise<string> {
  const response = await fetch("/api/payment-intents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      // Map WalletCustomerCreateAttributes on your server — it is not
      // CreateCustomerInput.
      customer: customerCreateAttributes,
      paymentIntent: paymentIntentCreateAttributes,
    }),
  });
  if (!response.ok) {
    throw new Error("Failed to create payment intent.");
  }
  const { token } = (await response.json()) as { token: string };
  return token;
}

function CheckoutWallets({ renderToken }: { renderToken: string }) {
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm({
    paymentIntentCreateAttributes,
    customerCreateAttributes,
    confirmPayment,
  }: {
    paymentIntentCreateAttributes: components["schemas"]["CreatePaymentIntentInput"];
    customerCreateAttributes: WalletCustomerCreateAttributes;
    confirmPayment: (token: string) => Promise<ConfirmPaymentResult>;
  }): Promise<ConfirmPaymentResult> {
    try {
      const token = await createPaymentIntentToken({
        paymentIntentCreateAttributes,
        customerCreateAttributes,
      });
      const result = await confirmPayment(token);
      if (result.status === "failed") {
        setError("Payment failed. Please try again.");
      }
      return result;
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unknown error");
      return { status: "failed" };
    }
  }

  return (
    <>
      <div style={{ display: "flex", gap: "12px" }}>
        <div style={{ flex: "1 1 0", minWidth: 0 }}>
          <AmosGooglePayButton
            renderToken={renderToken}
            amount="50.00"
            merchantName="Example Store"
            onConfirm={handleConfirm}
          />
        </div>
        <div style={{ flex: "1 1 0", minWidth: 0 }}>
          <AmosApplePayButton
            renderToken={renderToken}
            amount="50.00"
            merchantName="Example Store"
            onConfirm={handleConfirm}
          />
        </div>
      </div>
      {error ? <p role="alert">{error}</p> : null}
    </>
  );
}
```

Do not call `validateForm` from the host in an express flow — create a payment intent inside `onConfirm`, then `await confirmPayment(token)`. Size the mount slot; omitted `buttonProps` keep paint defaults and fill the iframe. Name, email, and billing address are always collected. Pass `phoneRequired: true` if you still need a phone (Apple Pay previously always collected one). Pass `shippingAddressRequired: true` to collect a shipping postal address.

`customerCreateAttributes` is `WalletCustomerCreateAttributes`, not `CreateCustomerInput`. Nested `billingAddress` / `shippingAddress` use Amos billing field names (`address_line1`, `state`, `postal_code`). `phone` and `shippingAddress` are omitted unless you opted in.

On Safari, Apple Pay uses the native payment sheet. On other browsers, Apple's QR handoff opens in a popup (`pay.apple.com`); while that popup is open, the SDK shows a waiting overlay with **Cancel payment**. After the buyer authorizes, Cancel is removed and the overlay shows **Completing your payment…** until `onConfirm` settles. A button that saves the card says **Finish saving your card…**, **Cancel** and **Saving your card…** instead, because nothing is charged in the sheet.

Optional visuals:

```tsx
<AmosGooglePayButton
  renderToken={renderToken}
  amount="50.00"
  merchantName="Example Store"
  height="48px"
  buttonProps={{ buttonType: "donate", buttonBorderType: "no_border" }}
  iframeProps={{ style: { borderRadius: "8px" } }}
  onConfirm={handleConfirm}
/>

<AmosApplePayButton
  renderToken={renderToken}
  amount="50.00"
  merchantName="Example Store"
  height="48px"
  buttonProps={{ type: "donate" }}
  iframeProps={{ style: { borderRadius: "8px" } }}
  onConfirm={handleConfirm}
/>
```

### Saving a wallet card without charging it (Google Pay and Apple Pay)

To save the payer's Apple Pay or Google Pay card for later (a subscription, a pledge, a card on file) pass `setup` and `onSetup` in place of `amount` and `onConfirm`. Nothing is charged in the sheet.

```tsx
<AmosGooglePayButton
  renderToken={renderToken}
  merchantName="Example Store"
  setup
  onSetup={async ({ customerCreateAttributes, confirmSetup }) => {
    // Create a setup intent on your server (POST /setup_intents).
    const { token } = await createSetupIntent({ customerCreateAttributes });
    return confirmSetup(token);
  }}
/>

<AmosApplePayButton
  renderToken={renderToken}
  merchantName="Example Store"
  setup={{
    paymentDescription: "Monthly gift to Example Store",
    managementURL: "https://store.example/account/payment-methods",
  }}
  onSetup={async ({ customerCreateAttributes, confirmSetup }) => {
    const { token } = await createSetupIntent({ customerCreateAttributes });
    return confirmSetup(token);
  }}
/>
```

By default the sheet shows $0.00. If you will charge the saved card (a $25 monthly gift, say), add `recurring` so the sheet shows that instead:

```tsx
<AmosGooglePayButton
  renderToken={renderToken}
  merchantName="Example Store"
  setup={{ recurring: { amount: "25.00" } }}
  onSetup={handleSetup}
/>

<AmosApplePayButton
  renderToken={renderToken}
  merchantName="Example Store"
  setup={{
    paymentDescription: "$25 monthly gift to Example Store",
    managementURL: "https://store.example/account/payment-methods",
    recurring: { amount: "25.00", intervalUnit: "month" },
  }}
  onSetup={handleSetup}
/>
```

`recurring` is `WalletRecurringCharge`: `amount` (major-currency string), `intervalUnit` (`"day"`, `"month"` or `"year"`, default `"month"`) and `intervalCount` (default `1`). It only changes what the sheet shows. Nothing is charged when the payer authorizes, and Amos doesn't schedule anything from it: create the subscription or charge yourself, as before. Apple shows it as a recurring payment with its interval. Google shows the amount as an estimated total and has no place for the interval, so say how often you charge on your page. Embeds that predate `recurring` ignore it and show $0.00.

Changing `setup` (a new amount, say) updates the mounted button. Inline objects and callbacks are fine: values are compared by content before anything is sent to the iframe, and the latest `onSetup` or `onConfirm` is the one called when the payer authorizes. The iframe remounts only when `renderToken` changes or the button switches between charging and saving.

A button either charges or saves: pass `amount` and `onConfirm`, or `setup` and `onSetup`, not both (TypeScript rejects a mix). A card authorized in a setup sheet can't be confirmed against a payment intent, and the reverse. Switching a rendered button between the two remounts its iframe.

A payment sheet returns a card that is good for one charge, so a setup sheet asks the wallet for one you can charge again. That changes what the payer is offered:

- **Google Pay** only offers cards saved to the payer's Google Account. A card that exists only on the payer's device is not offered.
- **Apple Pay** asks for a merchant token with a recurring payment request, which Apple requires you to describe. `paymentDescription` is shown in the sheet. `managementURL` must be an `https` page on your site where the payer can update or remove the saved payment method; Apple links to it from the payer's Wallet. The button stays disabled until both are valid, and it does not appear on devices older than iOS 16 or macOS 13.

### Saving a payment method with setup intent (credit card)

```tsx
import { useRef, useState } from "react";
import {
  AmosCreditCardPaymentMethodForm,
  confirmSetup,
  validateForm,
} from "@amos.com/react-amos-js";

function SavePaymentMethodForm() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    setIsProcessing(true);
    setError(null);

    try {
      const isValid = await validateForm({ iframeRef });

      if (!isValid) {
        setError("Please complete the card form before continuing.");
        return;
      }

      const response = await fetch("/api/setup-intents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: { email: "customer@example.com" },
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to create setup intent.");
      }

      const { token } = await response.json();
      const result = await confirmSetup({ iframeRef, token });
      if (result.status !== "succeeded") {
        setError("Failed to save the payment method.");
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unknown error");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <AmosCreditCardPaymentMethodForm
        ref={iframeRef}
        renderToken="the-render-token-that-you-created-on-dashboard.amos.com"
      />
      {error ? <p>{error}</p> : null}
      <button type="submit" disabled={isProcessing}>
        {isProcessing ? "Processing..." : "Save payment method"}
      </button>
    </form>
  );
}
```

### Linking a bank account to pay out to (external bank account intent)

Create the intent on your server (`POST /external_bank_account_intents`) and pass its id. The form shows the intent's status and the account holder fields. Plaid Link opens on your page: Embedded Institution Search below the form for a first link, or Link's overlay to enter micro-deposit codes. Returning customers get the same component with the same intent id; it shows whatever step the intent is on.

```tsx
import { useRef, useState } from "react";
import {
  AmosExternalBankAccountForm,
  confirmExternalBankAccount,
  type ExternalBankAccountScreen,
} from "@amos.com/react-amos-js";

// Your server calls POST /external_bank_account_intents/:id/embed_token.
async function mintEmbedToken(intentId: string): Promise<string> {
  const response = await fetch(`/api/payout-accounts/${intentId}/token`, {
    method: "POST",
  });
  const { token } = await response.json();
  return token;
}

function PayoutBankAccountForm({ intentId }: { intentId: string }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [screen, setScreen] = useState<ExternalBankAccountScreen>();
  const [isValid, setIsValid] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit =
    screen === "connect" || screen === "code" || screen === "finish";

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsProcessing(true);
    setError(null);
    try {
      const token = await mintEmbedToken(intentId);
      const result = await confirmExternalBankAccount({ iframeRef, token });
      if (result.status === "failed") {
        setError(result.retryable ? "Please try again." : "Could not link this bank.");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <AmosExternalBankAccountForm
        ref={iframeRef}
        renderToken="the-render-token-that-you-created-on-dashboard.amos.com"
        intentId={intentId}
        getEmbedToken={mintEmbedToken}
        onStateChange={(event) => setScreen(event.screen)}
        onValidityChange={(event) => setIsValid(event.isValid)}
      />
      {error ? <p>{error}</p> : null}
      {canSubmit ? (
        <button type="submit" disabled={!isValid || isProcessing}>
          {isProcessing ? "Connecting..." : "Connect bank account"}
        </button>
      ) : null}
    </form>
  );
}
```

### Onboarding an organization (legal entity application)

`AmosOnboarding` is the whole application in one component. Pass the application id when you have one; without it, the form opens on a start screen (legal name and kind of organization) and calls `createApplication`, which your server turns into `POST /legal_entity_applications`. Save the id it returns and pass it next time: the form resumes wherever the application stands, including any request from an underwriter.

```tsx
import { useCallback, useRef } from "react";
import {
  AmosOnboarding,
  type OnboardingCreateApplicationInput,
  refreshOnboarding,
} from "@amos.com/react-amos-js";

function Application({ applicationId }: { applicationId: string | null }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Your server calls POST /legal_entity_applications/:id/embed_token.
  const getEmbedToken = useCallback(async (id: string) => {
    const response = await fetch(`/api/applications/${id}/token`, {
      method: "POST",
    });
    return (await response.json()).token as string;
  }, []);

  // Your server calls POST /legal_entity_applications and saves the id.
  // Answer { errors } with the API's 422 errors to show them on the form.
  const createApplication = useCallback(
    async (application: OnboardingCreateApplicationInput) => {
      const response = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(application),
      });
      return response.json();
    },
    [],
  );

  return (
    <AmosOnboarding
      ref={iframeRef}
      renderToken="the-render-token-that-you-created-on-dashboard.amos.com"
      applicationId={applicationId}
      getEmbedToken={getEmbedToken}
      createApplication={createApplication}
      onSubmitted={() => refreshOnboarding({ iframeRef })}
    />
  );
}
```

## API reference

### `validateForm({ iframeRef })`

Validates the embedded card/bank iframe form before payment confirmation.

**Parameters:**

- `iframeRef` (`React.RefObject<HTMLIFrameElement | null> | undefined`, required)

**Returns:** `Promise<boolean>` (resolves to `false` after 5 seconds if the iframe does not respond).

### `confirmPayment({ iframeRef, token, defaultValues? })`

Confirms a payment intent in the embedded iframe flow. Resolves `{ status: "succeeded", paymentIntent }`, `{ status: "failed", paymentIntent? }` on decline, or `{ status: "failed", error: "timeout" }` if the iframe does not respond within 15 seconds (`CONFIRM_TIMEOUT_MS`). Optional `defaultValues` are applied immediately before building the payment method (including hidden name and extra billing fields) and do not replace the last `defaultValues` prop used by `resetForm`.

**Parameters:**

- `iframeRef` (`React.RefObject<HTMLIFrameElement | null> | undefined`, required)
- `token` (typed as `Pick<components["schemas"]["EmbedToken"], "token">` — the embed JWT string returned by your server)
- `defaultValues` (`PaymentMethodFormDefaultValues`, optional)

**Returns:** `Promise<ConfirmPaymentResult>` — use `isConfirmTimeout(result)` to treat a timeout as uncertain (do not retry), and `isConfirmTokenExpired(result)` to detect an expired embed token (nothing was charged; confirm again with a new token). Embed aborts hung `/confirm` at 10s and posts the same timeout result; the SDK wait is strictly above that.

### `confirmSetup({ iframeRef, token, defaultValues? })`

Confirms a setup intent in the embedded iframe flow. Use this when saving a payment method for future use. Optional `defaultValues` behave the same as on `confirmPayment`. Same 15-second timeout window and `isConfirmTimeout` rule as `confirmPayment`, and the same `isConfirmTokenExpired` result when the embed token expired.

**Parameters:**

- `iframeRef` (`React.RefObject<HTMLIFrameElement | null> | undefined`, required)
- `token` (same `Pick<components["schemas"]["EmbedToken"], "token">` embed JWT string as for payment confirmation)
- `defaultValues` (`PaymentMethodFormDefaultValues`, optional)

**Returns:** `Promise<ConfirmSetupResult>`

### `resetForm({ iframeRef })`

Clears all field values and API errors in the embedded card/bank iframe form, then restores the last `defaultValues` prop. Call after a failed confirm when the customer wants to try again (for example, after a successful payment when starting a new one).

**Parameters:**

- `iframeRef` (`React.RefObject<HTMLIFrameElement | null> | undefined`, required)

**Returns:** `void`

### `focusField({ iframeRef, field })`

Focus a named control inside the card or bank iframe. No-op if the field is not rendered, or while Plaid Embedded Institution Search is showing. Call from a click or keydown handler; some browsers ignore focus without a user gesture.

`field` is one of: `cardNumber`, `expiration`, `cvc`, `cardholderName`, `accountHolderName`, `accountNumber`, `confirmAccountNumber`, `routingNumber`, `accountType`, `accountHolderType`, `addressLine1`, `addressLine2`, `city`, `state`, `postalCode`, `country`.

**Parameters:**

- `iframeRef` (`React.RefObject<HTMLIFrameElement | null> | undefined`, required)
- `field` (`PaymentMethodFormField`, required)

**Returns:** `void`

### `AmosCreditCardPaymentMethodForm`

Renders the secure credit card iframe form. A field-shaped skeleton with an opaque background is shown immediately (sized from `appearance`, including resting `.Input` / `.Label` rules). The iframe stays at opacity 1 with an explicit pixel width and height, and is `inert`, until appearance is applied, or for 1.5s after the postMessage handshake starts (`IFRAME_READY`) if appearance never acks.

**Required props:**

- `renderToken` (`string`)

**Optional props:**

- `appearance` (`{ themeVariables?: Partial<Record<ThemeVariable, string>>; labels?: "above" | "floating" | "placeholder"; fonts?: FontSource[]; rules?: Partial<Record<AppearanceRuleSelector, AppearanceRuleDeclarations>> }`) — appearance overrides for the iframe UI (see [Appearance](#appearance))

- `additionalFields` (`{ cardholderName: boolean }`) — set `additionalFields={{ cardholderName: true }}` to render the cardholder name field in the iframe (`false` by default)
- `billingAddressRequirement` (`"country" | "full"`, defaults to `"country"`) — how much billing address the iframe collects. `country` collects country / region and, for CA / PR / GB / US, a postal code (labeled ZIP for the United States). `full` shows a full street address form with Smarty autocomplete.
- `defaultValues` (`{ accountHolderName?: string; cardholderName?: string; billingAddress?: { name?, email?, phone?, line1?, line2?, city?, state?, postalCode?, country? } }`) — seed account-holder name, cardholder name, and billing address. Provided keys overwrite matching fields, including ones the customer already edited. `cardholderName` is applied and confirmed only when that input is shown. Billing fields are sent on confirm even when those inputs are hidden (`country` billing mode). Never send PAN, CVC, account number, or routing number.
- `onValidityChange` (`(event: { isValid: boolean }) => void`) — called when form validity changes. `isValid` is true when all required fields are present and valid. Does not include PCI data. Use this to enable or disable your checkout button.
- `onCardBrandChanged` (`(event: { brand: CardBrand | null }) => void`) — called when the detected card brand changes. `brand` is `"visa"`, `"mastercard"`, `"amex"`, `"discover"`, `"diners"`, or `"jcb"`, or `null` when the field is empty or the number does not match a known brand. Does not include PCI data.
- `onPostalCodeChange` (`(event: { postalCode: string | null; country: string }) => void`) — called when the customer commits a billing postal code, or clears one. `postalCode` is a finished code, or `null` when a finished code is deleted or the country changes. Incomplete keystrokes are not reported. US and PR commit at 5 digits (ZIP+4 is reported as the first 5). Canada commits as `A1A 1A1`. The UK commits at a full postcode. Not called for `defaultValues`, so a host can copy its own postal field into the iframe until the first callback and then stop. Debounce shipping-rate requests in the host. Card and bank forms only.
- `onEscapeKeyPressed` (`() => void`) — called when the customer presses Escape in the iframe. PCI-safe — no field values. Use this to close a host modal that contains the iframe. Not fired while an iframe dropdown or address suggestion list is open (that Escape dismisses the overlay first), or while Plaid Embedded Institution Search is showing. The parent cannot attach a keydown listener for this itself because the iframe is cross-origin.
- `onLoadError` (`(event: IframeLoadErrorEvent) => void`) — called once if the iframe has not posted `IFRAME_READY` within 15 seconds of mount (`IFRAME_LOAD_TIMEOUT_MS`). Usually `js.amos.com` is blocked on this device or network (iOS Content & Privacy Restrictions, a work firewall, a content blocker), so nothing inside the iframe can report it. `event` is `{ reason: "timeout", loaded, reloaded, elapsedMs, origin }`; `loaded: true` means something other than the embed loaded, such as a block page. Report it to your own error tracker and tell the customer the payment fields could not load. On a very slow connection the iframe can still become ready afterwards.

Enter in a card or bank iframe field submits the enclosing host `<form>` via `requestSubmit()` (same as Stripe Elements). Handle that form's `onSubmit` — the parent page cannot see keys typed in the cross-origin iframe. No-op if the component is not inside a `<form>`, or while Plaid Embedded Institution Search is showing.

**Also accepts:** standard iframe props (`React.ComponentProps<"iframe">`), minus `src`, `title`, `name`, `role`, `allow`, `sandbox`, `width`, and `height`. The SDK sets those. `style.width` and `style.height` are ignored so the frame keeps a definite pixel size. Card and bank frames are sandboxed to forms, scripts, and the embed origin. Wallet frames also allow the payment-sheet popup.

### `AmosBankAccountPaymentMethodForm`

Renders the secure bank account iframe form. A field-shaped skeleton with an opaque background is shown immediately (sized from `appearance`, including resting `.Input` / `.Label` rules). The iframe stays at opacity 1 with an explicit pixel width and height, and is `inert`, until appearance is applied, or for 1.5s after the postMessage handshake starts (`IFRAME_READY`) if appearance never acks.

When `requireAchVerification` is true (or `intent` is `"setup"`), and the render token allows verification, the SDK hides the routing/account iframe and mounts [Plaid Embedded Institution Search](https://plaid.com/docs/link/embedded-institution-search/) in the parent. A **350px pulse skeleton** covers that slot until Plaid's `onLoad` (1.5s fallback). Do not overlay a host loader. Hosts do not proxy Pay API (`POST /plaid_link_tokens`); embed does that with `PAY_API_KEY`. Do not put Plaid secrets in the browser.

**Two kinds of Plaid session.** `requireAchVerification` and `intent="setup"` only ever mount **Embedded Institution Search**. Re-entering a connection the customer already added — typing micro-deposit codes — is a **regular** Link session, and Plaid forbids Embedded Institution Search in update mode entirely, which is why the SDK exposes it as a separate call (`openPlaidPopupLink`) instead of another prop. To link a bank account to pay out to (an external bank account intent), use [`AmosExternalBankAccountForm`](#amosexternalbankaccountform), which runs both kinds of session for you.

After Link succeeds, Institution Search is replaced by a connected-account row: institution name, masked account (`****` plus last4, or "Connected"), and an outline Disconnect button. Disconnect clears the linked account and shows Institution Search again. The row uses existing `appearance.themeVariables` (`--border`, `--background`, `--foreground`, `--muted` falling back to `--accent`, `--muted-foreground`, `--accent`, `--accent-foreground`, `--radius`, `--ring`). In dark mode the Disconnect border uses `--input`. No new theme variable or appearance rule is required.

**Required props:** same as `AmosCreditCardPaymentMethodForm` — `renderToken`.

**Optional props:** same as `AmosCreditCardPaymentMethodForm` — `appearance`, `billingAddressRequirement`, `defaultValues`, `onValidityChange` (`isValid` is also true after Plaid returns credentials), `onPostalCodeChange`, `onEscapeKeyPressed`, `onLoadError` — plus:

- `requireAchVerification` (`boolean`, defaults to `false`) — when true, show Plaid Embedded Link instead of routing/account fields. Ignored for `intent="setup"` (always Plaid) and when the render token has bank `verification: false`. Hosts that still have an ACH threshold should compute this themselves and pass a new value when the charge changes. Changing this prop hides or shows Link; it does not remount the bank form or destroy the Embedded handler.
- `intent` (`"payment" | "setup"`, defaults to `"payment"`) — `"setup"` always shows Plaid unless the render token disables verification. Use this when saving a bank account for later charges.

```tsx
<AmosBankAccountPaymentMethodForm
  renderToken={renderToken}
  requireAchVerification
/>
```

Setup (always Plaid, unless the render token disables verification):

```tsx
<AmosBankAccountPaymentMethodForm
  renderToken={renderToken}
  intent="setup"
/>
```

`validateForm` / `confirmPayment` / `confirmSetup` stay iframe-based. When Plaid succeeded, confirm sends `payment_method.plaid` (`public_token`, `account_id`) and does not require typed account numbers.

**CSP:** the parent page must allow Plaid’s script and frames, for example `script-src https://cdn.plaid.com` and `frame-src https://cdn.plaid.com https://*.plaid.com`. Amos never loads `PLAID_SECRET` / `PLAID_CLIENT_ID` in the SDK or embed iframe.

**Also accepts:** the same iframe props as the card form. `sandbox`, `width`, and `height` stay under SDK control.

### `AmosExternalBankAccountForm`

Links a bank account to pay out to through an external bank account intent. The iframe reads the intent, shows its status, and collects the account holder name and type, which the API needs on every confirm. Plaid Link runs in your page, below the iframe: Embedded Institution Search when the intent needs a first link (`connect`), or a button that opens Link's overlay to enter micro-deposit codes (`code`). After a bank is picked, Institution Search is replaced by the same connected-account row and Disconnect button as `AmosBankAccountPaymentMethodForm`. The iframe mints Plaid link tokens itself; your page never sees an Amos API key or Plaid secret.

**Required props:**

- `renderToken` (`string`) — a valid render token. It doesn't need to allow any particular payment method.
- `intentId` (`string`) — the external bank account intent. Changing it remounts the form.
- `getEmbedToken` (`(intentId: string) => Promise<string>`) — returns an embed token your server mints with `POST /external_bank_account_intents/:id/embed_token`. Embed tokens expire within seconds, so the form calls it before each call it makes for the intent: reading it, and minting the Plaid Link token. Keep it stable across renders (`useCallback`).

**Optional props:**

- `appearance` — same as the card form (see [Appearance](#appearance)). Also themes the Plaid panel.
- `onStateChange` (`(event: { screen, institutionName, mask, error? }) => void`) — called with each screen the form shows. `screen` is `connect` (first link), `code` (enter micro-deposit codes), `finish` (verified; confirm to finish), `verifying` (the bank is still checking; poll with `refreshExternalBankAccount`), `deposits_sent`, `done`, `failed`, `closed`, or `unavailable`. Only `connect`, `code`, and `finish` accept a confirm, so hide your submit button on the others.
- `onValidityChange` (`(event: { isValid: boolean }) => void`) — `isValid` is true once the account holder is filled in and the bank step is done: a bank picked in Plaid on `connect`, the overlay finished on `code`, or nothing more on `finish`.
- `onEscapeKeyPressed` (`() => void`)

**Also accepts:** the same iframe props as the card form. Same Plaid CSP as `AmosBankAccountPaymentMethodForm`.

### `confirmExternalBankAccount({ iframeRef, token, metadata? })`

Submits `AmosExternalBankAccountForm`. `token` is the intent's embed token: mint it on your server with `POST /external_bank_account_intents/:id/embed_token` right before calling this, because it expires within seconds. Never throws.

**Returns:** `Promise<ExternalBankAccountConfirmResult>`:

- `{ status: "succeeded", externalAccountId?, mask? }` — linked. Still confirm on your server before paying out.
- `{ status: "requires_verification", verificationStatus? }` — micro-deposits were sent; the customer comes back with the same intent to enter the codes.
- `{ status: "failed", reason, retryable, error? }` — `reason` is `timeout`, `holder_required`, `unauthorized` (the embed token expired), `forbidden`, `rejected`, or `unknown`. When `retryable`, mint a new token and call again. After a `timeout` the SDK replays the same request (same idempotency key), so a retry never links twice. A `rejected` first link has already been reset: the form shows Institution Search again.

### `refreshExternalBankAccount({ iframeRef })`

Reads the intent again and shows its current screen, e.g. on an interval while `onStateChange` reports `verifying`. Returns `void`; the new screen arrives through `onStateChange`.

### `AmosOnboarding`

The whole legal entity application in one iframe. A new applicant starts by giving the legal name and saying what kind of organization it is (nonprofit, for-profit business or government agency; a for-profit picks its entity type, a nonprofit its category); from then on the form opens on a task list of six sections (Legal Entity, Merchant, Principals, Bank Account, Supporting Documentation for the IRS EIN letter, Survey), each with a status and done in any order, then a check-your-answers page to submit from. Under Principals, the applicant adds themselves if they are an owner or officer, confirming their email with a 6-digit code, and invites the others, who each complete their own details and verify their identity from an emailed link. Nobody has to verify before invites go out or before submitting, but Amos keeps the application pending until one owner or officer has verified both their email and their identity. When an underwriter asks for more, the request shows on the task list and the applicant resubmits from the same form. Every field goes from the iframe to `/embed/legal_entity_applications/{id}/…`, except a new application's start screen (see `createApplication`). Plaid Link opens on your page, as an overlay, when the applicant links the payout bank account or a principal verifies their identity. The form makes the link token and records the result, so there is nothing to wire up, but your page's CSP has to allow Plaid as it does for [`AmosBankAccountPaymentMethodForm`](#amosbankaccountpaymentmethodform).

**Required props:**

- `renderToken` (`string`) — any valid render token.
- `getEmbedToken` (`(applicationId: string) => Promise<string>`) — an embed token your server mints with `POST /legal_entity_applications/:id/embed_token`. Called before each call the form makes. Keep it stable (`useCallback`).

**Optional props:**

- `applicationId` (`string | null`) — the application to show. Omit it to start a new one. Changing it remounts, so don't feed the id from `onApplicationCreated` back in.
- `createApplication` (`(application: OnboardingCreateApplicationInput, organization?: OnboardingOrganization) => Promise<{ applicationId } | { errors }>`) — required without an `applicationId`. Called when the applicant clicks **Start application**. `application` is the body for `POST /legal_entity_applications`: `legal_name`, plus the `entity_type` the applicant's choices settle and, when that settles it, the `ownership_type`. Create it on your server and resolve its id, or the API's 422 `errors`. `organization` is `{ doingBusinessAs, organizationType, businessCategory }`, for your own records: `doingBusinessAs` is the legal name at this point, and it is `undefined` for a government agency, which the SDK has no organization type for. The form saves the name and category to the merchant application itself. No tax ID passes through your page.
- `onApplicationCreated` (`({ applicationId }) => void`) — save the id to resume later.
- `onStateChange` (`(event: OnboardingStateEvent) => void`) — `applicationId`, `applicationState`, `step` and `openRequirements` (`{ requirementType, message }`) after every read and save. No field values.
- `onSubmitted` (`({ applicationId, applicationState }) => void`) — the applicant submitted or resubmitted. Confirm with the webhook.
- `appearance` (`OnboardingAppearance`) — see [Application form](#application-form).

### `refreshOnboarding({ iframeRef })`

Reads the application again, e.g. after your server gets a `legal_entity_application.*` webhook or when the applicant returns to the tab.

### `AmosBitcoinCheckout`

The bitcoin checkout. It shows a short notice until `confirmBitcoinPayment` is called, then a QR code the payer scans with a bitcoin wallet.

**Required props:**

- `renderToken` (`string`) — its allowed payment methods must include bitcoin. Changing it remounts, which discards a QR code that is showing.

**Optional props:**

- `onCheckoutStarted` (`({ expiresAt }) => void`) — the QR code is on screen and the iframe is waiting for the payer. `expiresAt` is the ISO 8601 time the QR code stops being payable.
- `appearance` (`Appearance`).
- `ref` and other iframe props, as on the card form.

### `confirmBitcoinPayment({ iframeRef, token })`

Starts the checkout in `AmosBitcoinCheckout` and waits for the payer. Resolves `ConfirmBitcoinPaymentResult`:

- `{ status: "succeeded", paymentIntent }` — the payment arrived.
- `{ status: "failed", error: "expired" }` — the QR code expired unpaid.
- `{ status: "failed" }` — the checkout could not start.
- `{ status: "failed", error: "timeout" }` — the iframe did not answer: no QR code within 15 seconds, or no result by 15 seconds after the expiry. Uncertain, not a decline; `isConfirmTimeout(result)` detects it.

Unlike `confirmPayment`, the Promise stays pending while the payer scans and pays, which can take minutes.

### `AmosGooglePayButton`

Renders the secure Google Pay iframe button (express checkout flow). A button-shaped skeleton with an opaque background is shown immediately. The iframe stays at opacity 1 with an explicit pixel width and height, and is `inert`, until appearance is applied, or for 1.5s after the postMessage handshake starts (`IFRAME_READY`) if appearance never acks.

**Required props:**

- `renderToken` (`string`)
- `merchantName` (`string`)
- Either `amount` and `onConfirm` to charge now, or `setup` and `onSetup` to save the card without charging it.
- `amount` (`string`) — major-currency decimal string shown in the wallet sheet (e.g. `"50.00"` for $50.00). The iframe converts this to cents in `paymentIntentCreateAttributes.amount`.
- `setup` (`true | GooglePaySetupOptions`) — save the card instead of charging it. `true` shows $0.00; `{ recurring: { amount } }` shows what you will charge as an estimated total. The sheet only offers cards saved to the payer's Google Account.
- `onSetup` (callback receiving `{ customerCreateAttributes, confirmSetup }`. Create a setup intent, then `return confirmSetup(token)` — `Promise<ConfirmSetupResult>`).
- `onConfirm` (callback receiving `{ paymentIntentCreateAttributes, customerCreateAttributes, confirmPayment }`. Create a payment intent, then `return confirmPayment(token)` — `Promise<ConfirmPaymentResult>`). `customerCreateAttributes` is `WalletCustomerCreateAttributes`, not `CreateCustomerInput` — map it on your server. Nested `billingAddress` / `shippingAddress` use Amos billing field names (`address_line1`, `state`, `postal_code`). `phone` and `shippingAddress` are omitted unless you passed `phoneRequired` / `shippingAddressRequired`.

**Optional props:**

- `height` (`string`, defaults to `"48px"`) — painted button height. CSS length (e.g. `"48px"`).
- `buttonProps` — native Google Pay button options. Omitted fields keep `"plain"` / `"fill"`. The button fills the iframe; size the mount slot, not the button. Compact: `buttonProps={{ buttonSizeMode: "static", style: { width: "240px" } }}`.
- `phoneRequired` (`boolean`, defaults to `false`) — collect a phone number in the Google Pay sheet.
- `shippingAddressRequired` (`boolean`, defaults to `false`) — collect a shipping postal address. Name, email, and billing address are always required.
- `onLoadError` (`(event: IframeLoadErrorEvent) => void`) — same as the card form's: the button iframe did not become ready within 15 seconds.
- `iframeProps` — applied to the host-page `<iframe>` (e.g. `className`, `style`, `id`). Use CSS lengths with units in `style` (`{ borderRadius: "8px" }`). `sandbox`, `width`, `height`, `style.width`, and `style.height` are ignored. Amos does not ship Tailwind — `className` only works if the host page defines those classes.

```tsx
<AmosGooglePayButton
  buttonProps={{ buttonType: "donate", buttonBorderType: "no_border" }}
  iframeProps={{ style: { borderRadius: "8px" } }}
  // ...required props
/>
```

### `AmosApplePayButton`

Renders the secure Apple Pay iframe button (express checkout flow). Same required props and callbacks as `AmosGooglePayButton`, except that `setup` is `ApplePaySetupOptions` (`{ paymentDescription: string; managementURL: string; recurring?: WalletRecurringCharge }`; Apple requires the first two) instead of `true | GooglePaySetupOptions`. A button-shaped skeleton with an opaque background is shown immediately. The iframe stays at opacity 1 with an explicit pixel width and height, and is `inert`, until appearance is applied, or for 1.5s after the postMessage handshake starts (`IFRAME_READY`) if appearance never acks.

**Optional props:**

- `height` (`string`, defaults to `"48px"`) — painted button height. CSS length (e.g. `"48px"`). Apple ignores CSS `height`; Amos maps this for you.
- `buttonProps` — native `<apple-pay-button>` attributes. Omitted fields keep Apple's `black` / `plain` / `en-US`. The button fills the iframe; size the mount slot, not the button. `style.width` also updates `--apple-pay-button-width` unless you set that custom property yourself.
- `phoneRequired` (`boolean`, defaults to `false`) — collect a phone number in the Apple Pay sheet. Pass `true` to keep the previous Apple Pay behavior of always collecting a phone.
- `shippingAddressRequired` (`boolean`, defaults to `false`) — collect a shipping postal address. Name, email, and billing address are always required.
- `onLoadError` — same as Google Pay.
- `iframeProps` — host-page `<iframe>` chrome (same as Google Pay).

```tsx
<AmosApplePayButton
  buttonProps={{
    buttonstyle: "white-outline",
    type: "buy",
    locale: "en-GB",
  }}
  iframeProps={{ style: { borderRadius: "8px" } }}
  // ...required props
/>
```

Only Amos domains need Apple merchant registration. The button and `ApplePaySession` run inside the Amos embed iframe. On Safari, the native payment sheet is used. On other browsers, Apple's QR handoff opens in a popup (`pay.apple.com`); while that popup is open, the SDK automatically shows a full-viewport waiting overlay on the host page with instructions and a **Cancel payment** button. After the buyer authorizes, the overlay switches to **Completing your payment…** and hides Cancel so the payer cannot double-pay. A button that saves the card uses setup copy instead (**Finish saving your card…**, **Cancel**, **Saving your card…**). You do not need to implement popup or overlay handling yourself.

### `formatGooglePayPaymentData({ paymentData })`

Transforms Google Pay payment data into an Amos-compatible `paymentMethod` payload. Use this when integrating with the raw Google Pay API (e.g. `@google-pay/button-react`) instead of `AmosGooglePayButton` — `AmosGooglePayButton` handles payment data internally and does not require this helper. Street and name come from CARD `billingAddress`; email from the top-level field; phone from shipping when present, otherwise billing.

**Parameters:**

- `paymentData` (`google.payments.api.PaymentData`, required)

**Returns:** `FormattedGooglePayPaymentData` — the `paymentMethod` field is typed for embed confirm endpoints, so no extra type assertions are needed at call sites.

### `createMessage(message)` / `decodeJwt(token)` / `getEmbedOrigin(renderToken)`

Re-exports of the same advanced helpers exposed by `@amos.com/amos-js`. Most integrators do not need to call these directly.

### `getCreditCardFormSrc(renderToken, additionalFields?, billingAddressRequirement?)` / `getBankAccountFormSrc(renderToken, billingAddressRequirement?, intent?)` / `getGooglePayButtonSrc(renderToken)` / `getApplePayButtonSrc(renderToken)`

Re-exports from `@amos.com/amos-js`. Build the iframe `src` URL for each form type. The React components call these for you.

Each URL includes the embed's canonical search params (`token`, `additionalFields`, `billingAddressRequirement`, `intent`) so the embed router does not 307 to fill in defaults. When the host page URL contains `amosDebug=1`, that flag is copied onto the iframe URL as well. After the iframe `load` event, if `IFRAME_READY` never arrives (stale HTML, missing JS chunk), the SDK rewrites `src` once with `amosReload` so the next document is a real navigation. Appearance is applied after handshake via `UPDATE_APPEARANCE`. A host-page skeleton with an opaque background covers the iframe until then. The iframe stays at opacity 1 with an explicit pixel width and height, and is uncovered 1.5s after the postMessage handshake starts (`IFRAME_READY`) if appearance never acks.

### `updateDefaultValues({ iframe, defaultValues })`

Re-export from `@amos.com/amos-js`. Push name and billing-address defaults into a mounted form. Passing a new `defaultValues` prop on the React component does the same.

### `appearanceWithDefaults(appearance, { initial })`

Re-export from `@amos.com/amos-js`. Fills omitted Inter `fonts` / `--font-family` (or a system stack when `fonts` is `[]`). The React components call this for you via the mount helpers. Only call it yourself if you are wiring `UPDATE_APPEARANCE` by hand: pass `initial: true` only for the first update after `IFRAME_READY`, and pass the merchant's last `appearance` (so a previous `fonts: []` is not overwritten).

### `openPlaidPopupLink({ token, onSuccess, onExit?, signal? })`

Re-export from `@amos.com/amos-js`. Opens a **regular** Plaid Link session — the only kind Plaid allows for **update** tokens (micro-deposit re-entry), which Embedded Institution Search cannot open. It loads `https://cdn.plaid.com/link/v2/stable/link-initialize.js` first, then renders Link as an **overlay in your document**, not a browser popup, so awaiting a token before opening does not cost you the user gesture. Despite the name, nothing here is React-specific. `AmosExternalBankAccountForm` already calls it for micro-deposit codes; use it only when you drive the iframe messages yourself.

**Parameters:**

- `token` (`string`, required) — a Plaid link token. The iframe asks for one with `EXTERNAL_BANK_ACCOUNT_LINK_TOKEN`, which also carries `mode: "new" | "update"`; only `update` needs this function.
- `onSuccess` (`(publicToken, metadata) => void`, required) — forward `publicToken` and `plaidAccountIdFromMetadata(metadata)` to the iframe as `CONFIRM_EXTERNAL_BANK_ACCOUNT_INTENT.plaid` (`{ public_token, account_id }`).
- `onExit` (`(error: { error_code?: string } | null) => void`, optional) — fires when Link exits (buyer closes it, or a Link-side error); `error_code === "INVALID_LINK_TOKEN"` means the token was stale, so mint another and open a new session.
- `signal` (`AbortSignal`, optional) — only checked before the session is created and opened; aborting later does not close the overlay, so still call the teardown.

**Returns:** `Promise<() => void>` — the teardown. Always call it: destroying the session is what removes the overlay and its `message` listeners, and every call builds a fresh Link frame, so skipping teardown stacks one overlay per session. `open()` throws on a destroyed session, so create a new one per re-entry instead of reusing.

```tsx
// One Link session per `EXTERNAL_BANK_ACCOUNT_LINK_TOKEN`, torn down when the
// slot unmounts or a new token arrives.
useEffect(() => {
  if (!linkToken) {
    return;
  }

  const controller = new AbortController();
  let unmounted = false;
  let stop: (() => void) | undefined;

  openPlaidPopupLink({
    token: linkToken,
    signal: controller.signal,
    onSuccess: (publicToken, metadata) => {
      // Post CONFIRM_EXTERNAL_BANK_ACCOUNT_INTENT to the iframe with
      // plaid: { public_token: publicToken, account_id: plaidAccountIdFromMetadata(metadata) }
    },
  }).then(
    (teardown) => {
      if (unmounted) {
        teardown();
        return;
      }
      stop = teardown;
    },
    () => {
      // Plaid never loaded (CSP, offline) — show a retry affordance.
    },
  );

  return () => {
    unmounted = true;
    controller.abort();
    stop?.();
  };
}, [linkToken]);
```

### Exported types

`@amos.com/react-amos-js` re-exports everything from `@amos.com/amos-js`, including `ConfirmPaymentResult`, `ConfirmSetupResult`, `isConfirmTimeout`, `CONFIRM_TIMEOUT_MS`, `PAYMENT_IFRAME_SANDBOX`, `WALLET_IFRAME_SANDBOX`, `PaymentMethodFormValidityChangeEvent`, `CardBrand`, `PaymentMethodFormCardBrandChangeEvent`, `PaymentMethodFormPostalCodeChangeEvent`, `FormattedGooglePayPaymentData`, `WalletCustomerCreateAttributes`, `WalletPostalAddress`, `WalletContactRequirements`, `Message`, `Appearance`, `ThemeVariable`, `FontSource`, `CssFontSource`, `CustomFontSource`, `AppearanceRuleSelector`, `AppearanceRuleDeclarations`, `PaymentMethodFormDefaultValues`, `PaymentMethodFormField`, `ExternalBankAccountConfirmResult`, `ExternalBankAccountFailureReason`, `ExternalBankAccountLinkMode`, `ExternalBankAccountScreen`, `ExternalBankAccountState`, `ExternalBankAccountVerificationStatus`, `OpenPlaidPopupLinkInput`, `ExternalBankAccountStateEvent`, and the per-form `*Options` / `*Controller` types. For OpenAPI schema types (e.g. `PaymentIntent`, `CreatePaymentIntentInput`), import `components` from `@amos.com/node`. Copy `PAYMENT_IFRAME_SANDBOX` or `WALLET_IFRAME_SANDBOX` onto a hand-built iframe before setting `src`.

## Notes and potential gotchas

- **`ref` / `iframeRef`**: for card and bank forms, pass `ref={iframeRef}` to the form component. The same `iframeRef` must be used when calling `validateForm`, `confirmPayment`, `confirmSetup`, `resetForm`, or `focusField`. The component forwards the ref to the inner iframe.
- **`confirmPayment` / `confirmSetup` are not settlement proof**: `{ status: "succeeded" }` means authorization succeeded (capture may still finish asynchronously). Verify payment or setup success on your backend via webhooks. Recoverable field errors stay in the iframe; a processor decline still resolves `{ status: "failed" }`. Declined confirms include the intent so you can read `state` without a follow-up GET. If the iframe never answers, the Promise resolves `{ status: "failed", error: "timeout" }` after 15 seconds (`CONFIRM_TIMEOUT_MS`, `isConfirmTimeout`) — that is uncertain, not a decline; do not retry as a new payment.
- **Same components for payment vs setup intents**: `AmosCreditCardPaymentMethodForm` and `AmosBankAccountPaymentMethodForm` support both payment intents and setup intents. The flow differs only by which server call you make and which confirmation function you use (`confirmPayment` vs `confirmSetup`).
- **Amount format**: for `AmosGooglePayButton` and `AmosApplePayButton`, `amount` is a major-currency decimal string (e.g. `"50.00"` for $50.00). For `components["schemas"]["CreatePaymentIntentInput"]` on the server (card/bank create, and the object the wallet iframe sends to `onConfirm`), `amount` is a number in cents (e.g. `5000`).
- **Embed host / CSP**: iframes load from `https://js.amos.com` (production) and `https://js-sandbox.amos.com` (sandbox) via `getEmbedOrigin`. Parent pages that pin CSP must allow `frame-src https://js.amos.com https://js-sandbox.amos.com` (and `Permissions-Policy payment=` for those origins) **before** upgrading this package. Older SDK versions still load `embed.amos.com` / `embed-sandbox.amos.com`.
- **Iframe handshake**: iframe URLs include canonical search params so the embed does not 307. When the host page URL contains `amosDebug=1`, that flag is copied onto the iframe URL. If the document loads but never posts `IFRAME_READY`, the SDK rewrites `src` once with `amosReload`. Appearance is applied after handshake. The iframe stays at opacity 1 under an opaque skeleton, with an explicit pixel width and height, until `UPDATED_APPEARANCE`, or for 1.5s after the postMessage handshake starts (`IFRAME_READY`) if appearance never acks. Embed messages match on origin plus `iframeName` when `contentWindow` identity changes.
- **Iframe sandbox**: mount helpers set `sandbox` before `src`. Card and bank frames use `PAYMENT_IFRAME_SANDBOX` (`allow-forms allow-same-origin allow-scripts`). Wallet frames use `WALLET_IFRAME_SANDBOX`, which also allows the payment-sheet popup (`allow-popups allow-popups-to-escape-sandbox`), and set `allow="payment"`. Hand-built iframes should copy the same attribute. Top-level navigation stays blocked. Host `sandbox`, `width`, and `height` props are ignored.
- **Plaid Embedded Link (ACH verification)**: load `cdn.plaid.com` from the **parent** document (see CSP on `AmosBankAccountPaymentMethodForm`). Merchants do not proxy Pay API; the bank iframe mints link tokens. Pass `requireAchVerification` when the host wants Plaid, or `intent="setup"` to always show it, unless the render token disables verification. Toggling that prop hides or shows the existing Embedded handler — it does not reload Institution Search. Confirm still goes through the bank iframe so Amos can attach `plaid` to the payment method. While Link loads, the SDK shows a 350px pulse skeleton until `onLoad` (1.5s fallback) — do not overlay a host loader. After success the same slot is a connected-account row (institution name, mask, outline Disconnect) styled with existing `themeVariables`. Disconnect shows Institution Search again.
- **Update-mode Plaid Link**: the bank component only mounts Embedded Institution Search. Micro-deposit re-entry needs a regular Link session; `AmosExternalBankAccountForm` opens one for you. If you build that flow by hand, call `openPlaidPopupLink()` yourself and always run its teardown, or the overlay and its `message` listeners stay behind and stack on the next attempt. Same CSP as the bank form (`script-src`/`frame-src` for `cdn.plaid.com` and `*.plaid.com`); the overlay is a `cdn.plaid.com` iframe in your document, not a window you can close.
- **Apple Pay waiting overlay**: on browsers where Apple's QR handoff opens in a popup (non-Safari), `AmosApplePayButton` shows a fixed full-viewport overlay on the host page. **Cancel payment** is available until the buyer authorizes; after that the overlay shows **Completing your payment…** with no Cancel, then hides when `onConfirm` settles. In setup mode the copy talks about saving the card, not a payment, and the overlay hides when `onSetup` settles. Avoid stacking other fixed UI above it.
- **Going framework-free**: if you need to use Amos outside of React (vanilla JS, another framework, etc.), use [`@amos.com/amos-js`](../amos-js) directly.

---

**Full product docs:** [docs.amos.com](https://docs.amos.com)
