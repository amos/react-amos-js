import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AmosBitcoinCheckout, confirmBitcoinPayment } from "./index";

const amos = vi.hoisted(() => {
  const controllers: Array<{
    iframe: HTMLIFrameElement;
    update: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  }> = [];
  const mountAmosBitcoinCheckout = vi.fn(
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
  const confirmBitcoinPayment = vi.fn(async () => ({
    status: "failed" as const,
    error: "expired" as const,
  }));
  return { controllers, mountAmosBitcoinCheckout, confirmBitcoinPayment };
});

vi.mock("@amos.com/amos-js", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  mountAmosBitcoinCheckout: amos.mountAmosBitcoinCheckout,
  confirmBitcoinPayment: amos.confirmBitcoinPayment,
}));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  amos.controllers.length = 0;
  amos.mountAmosBitcoinCheckout.mockClear();
  amos.confirmBitcoinPayment.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("AmosBitcoinCheckout", () => {
  test("mounts once with the render token and forwards the iframe ref", () => {
    const ref = createRef<HTMLIFrameElement>();
    act(() =>
      root.render(<AmosBitcoinCheckout ref={ref} renderToken="render.jwt" />),
    );

    expect(amos.mountAmosBitcoinCheckout).toHaveBeenCalledTimes(1);
    expect(amos.mountAmosBitcoinCheckout.mock.calls[0]?.[1]).toMatchObject({
      renderToken: "render.jwt",
    });
    expect(ref.current).toBe(amos.controllers[0]?.iframe);
  });

  test("updates a new callback in place and remounts for another render token", () => {
    const render = (renderToken: string, onCheckoutStarted = vi.fn()) =>
      act(() =>
        root.render(
          <AmosBitcoinCheckout
            renderToken={renderToken}
            onCheckoutStarted={onCheckoutStarted}
          />,
        ),
      );

    render("render.jwt");
    const next = vi.fn();
    render("render.jwt", next);
    expect(amos.mountAmosBitcoinCheckout).toHaveBeenCalledTimes(1);
    expect(amos.controllers[0]?.update).toHaveBeenCalledWith({
      onCheckoutStarted: next,
    });

    render("other.jwt");
    expect(amos.mountAmosBitcoinCheckout).toHaveBeenCalledTimes(2);
    expect(amos.controllers[0]?.destroy).toHaveBeenCalled();
  });

  test("confirmBitcoinPayment confirms through the mounted iframe", async () => {
    const ref = createRef<HTMLIFrameElement>();
    act(() =>
      root.render(<AmosBitcoinCheckout ref={ref} renderToken="render.jwt" />),
    );

    await expect(
      confirmBitcoinPayment({ iframeRef: ref, token: "embed.jwt" }),
    ).resolves.toEqual({ status: "failed", error: "expired" });
    expect(amos.confirmBitcoinPayment).toHaveBeenCalledWith({
      iframe: ref.current,
      token: "embed.jwt",
    });
  });
});
