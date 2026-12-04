import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  AmosBankAccountPaymentMethodForm,
  AmosCreditCardPaymentMethodForm,
} from "./index";

const amos = vi.hoisted(() => {
  const mount = vi.fn(
    (container: HTMLElement, _options: Record<string, unknown>) => {
      const iframe = document.createElement("iframe");
      container.append(iframe);
      return { iframe, update: vi.fn(), destroy: vi.fn(() => iframe.remove()) };
    },
  );
  return { mount };
});

vi.mock("@amos.com/amos-js", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  mountAmosCreditCardPaymentMethodForm: amos.mount,
  mountAmosBankAccountPaymentMethodForm: amos.mount,
}));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  amos.mount.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("onLoadError", () => {
  test("the card form passes it to the mount, not to the iframe", () => {
    const onLoadError = vi.fn();
    act(() => {
      root.render(
        <AmosCreditCardPaymentMethodForm
          renderToken="token"
          onLoadError={onLoadError}
        />,
      );
    });

    expect(amos.mount.mock.calls[0]?.[1]).toMatchObject({ onLoadError });
    expect(host.querySelector("iframe")?.hasAttribute("onLoadError")).toBe(
      false,
    );
  });

  test("the bank form passes it to the mount", () => {
    const onLoadError = vi.fn();
    act(() => {
      root.render(
        <AmosBankAccountPaymentMethodForm
          renderToken="token"
          onLoadError={onLoadError}
        />,
      );
    });

    expect(amos.mount.mock.calls[0]?.[1]).toMatchObject({ onLoadError });
  });
});
