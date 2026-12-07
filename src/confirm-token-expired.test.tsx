import { expect, test } from "vitest";
import { CONFIRM_TOKEN_EXPIRED_ERROR, isConfirmTokenExpired } from "./index";

test("re-exports the expired embed token result from amos-js", () => {
  expect(CONFIRM_TOKEN_EXPIRED_ERROR).toBe("token_expired");
  expect(
    isConfirmTokenExpired({ status: "failed", error: "token_expired" }),
  ).toBe(true);
  expect(isConfirmTokenExpired({ status: "failed" })).toBe(false);
});
