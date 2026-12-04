import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AmosApplePayButton, AmosGooglePayButton } from "./index";

const amos = vi.hoisted(() => {
  const controllers: Array<{
    iframe: HTMLIFrameElement;
    update: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  }> = [];
  const mount = vi.fn(
    (container: HTMLElement, _options: Record<string, unknown>) => {
      const iframe = document.createElement("iframe");
      container.append(iframe);
      const controller = {
        iframe,
        update: vi.fn(),
        destroy: vi.fn(() => iframe.remove()),
      };
      controllers.push(controller);
      return controller;
    },
  );
  return { controllers, mount };
});

vi.mock("@amos.com/amos-js", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  mountAmosGooglePayButton: amos.mount,
  mountAmosApplePayButton: amos.mount,
}));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

let root: Root;
let host: HTMLDivElement;

const onConfirm = async () => ({ status: "failed" as const });
const onSetup = async () => ({ status: "failed" as const });
const applePaySetup = {
  paymentDescription: "Monthly gift to Acme",
  managementURL: "https://acme.example/account/payment-methods",
};

function mountedOptions(call = 0): Record<string, unknown> | undefined {
  return amos.mount.mock.calls[call]?.[1];
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  amos.controllers.length = 0;
  amos.mount.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("wallet buttons", () => {
  test("a button that charges mounts with amount and onConfirm only", () => {
    act(() =>
      root.render(
        <AmosGooglePayButton
          renderToken="render.jwt"
          merchantName="Acme"
          amount="50.00"
          onConfirm={onConfirm}
        />,
      ),
    );

    expect(mountedOptions()).toMatchObject({ amount: "50.00", onConfirm });
    expect(mountedOptions()).not.toHaveProperty("setup");
    expect(mountedOptions()).not.toHaveProperty("onSetup");
  });

  test("passes onLoadError to the mount", () => {
    const onLoadError = vi.fn();
    act(() =>
      root.render(
        <AmosApplePayButton
          renderToken="render.jwt"
          merchantName="Acme"
          amount="50.00"
          onConfirm={onConfirm}
          onLoadError={onLoadError}
        />,
      ),
    );

    expect(mountedOptions()).toMatchObject({ onLoadError });
  });

  test("Google Pay mounts a button that saves the card", () => {
    act(() =>
      root.render(
        <AmosGooglePayButton
          renderToken="render.jwt"
          merchantName="Acme"
          setup
          onSetup={onSetup}
        />,
      ),
    );

    expect(mountedOptions()).toMatchObject({ setup: true, onSetup });
    expect(mountedOptions()).not.toHaveProperty("amount");
    expect(mountedOptions()).not.toHaveProperty("onConfirm");
  });

  test("Apple Pay passes the description and management URL", () => {
    act(() =>
      root.render(
        <AmosApplePayButton
          renderToken="render.jwt"
          merchantName="Acme"
          setup={applePaySetup}
          onSetup={onSetup}
        />,
      ),
    );

    expect(mountedOptions()).toMatchObject({ setup: applePaySetup, onSetup });
  });

  test("updates setup options in place", () => {
    const render = (paymentDescription: string) =>
      act(() =>
        root.render(
          <AmosApplePayButton
            renderToken="render.jwt"
            merchantName="Acme"
            setup={{ ...applePaySetup, paymentDescription }}
            onSetup={onSetup}
          />,
        ),
      );

    render("Monthly gift to Acme");
    render("Annual gift to Acme");

    expect(amos.mount).toHaveBeenCalledTimes(1);
    expect(amos.controllers[0]?.update).toHaveBeenLastCalledWith({
      setup: { ...applePaySetup, paymentDescription: "Annual gift to Acme" },
    });
  });

  test("remounts when a button switches from saving to charging", () => {
    act(() =>
      root.render(
        <AmosGooglePayButton
          renderToken="render.jwt"
          merchantName="Acme"
          setup
          onSetup={onSetup}
        />,
      ),
    );
    act(() =>
      root.render(
        <AmosGooglePayButton
          renderToken="render.jwt"
          merchantName="Acme"
          amount="50.00"
          onConfirm={onConfirm}
        />,
      ),
    );

    expect(amos.mount).toHaveBeenCalledTimes(2);
    expect(amos.controllers[0]?.destroy).toHaveBeenCalled();
    expect(mountedOptions(1)).toMatchObject({ amount: "50.00", onConfirm });
    expect(mountedOptions(1)).not.toHaveProperty("setup");
  });

  test("Google Pay takes a recurring charge in place of setup", () => {
    const render = (setup: true | { recurring: { amount: string } }) =>
      act(() =>
        root.render(
          <AmosGooglePayButton
            renderToken="render.jwt"
            merchantName="Acme"
            setup={setup}
            onSetup={onSetup}
          />,
        ),
      );

    render(true);
    render({ recurring: { amount: "25.00" } });

    // Still saving the card, so the iframe stays mounted.
    expect(amos.mount).toHaveBeenCalledTimes(1);
    expect(amos.controllers[0]?.update).toHaveBeenLastCalledWith({
      setup: { recurring: { amount: "25.00" } },
    });
  });
});
