import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { closeAll, openAs, register, screenshotsOnFailure, type Account } from "./helpers";

screenshotsOnFailure();

// the same secret run.mjs gives the e2e server
const SECRET = "e2e-only-secret-not-used-anywhere-else";
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
function tokenFor(userId: string, iat: number, exp: number, secret = SECRET) {
  const head = b64({ alg: "HS256", typ: "JWT" });
  const body = b64({ userId, iat, exp });
  const sig = createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}
const userIdOf = (acc: Account) => JSON.parse(Buffer.from(acc.token.split(".")[1]!, "base64url").toString()).userId as string;

/**
 * 🔑 (2026-12-03) A login that ran out while the app sat open (a week in a voice channel) is renewed, not thrown
 * out; a forged one still goes to the login page, which says why and remembers the name.
 */
test("изтекла сесия → подновява се сама; фалшива → към входа с причина", async ({ browser }) => {
  test.setTimeout(90_000);
  const ana = await register("refr");
  const now = Math.floor(Date.now() / 1000);
  const expired = tokenFor(userIdOf(ana), now - 9 * 86400, now - 2 * 86400);
  const a = await openAs(browser, { ...ana, token: expired });
  await expect(a.page.locator(".server-list, .channel-list, .app-shell").first()).toBeVisible({ timeout: 20_000 });
  await a.page.waitForTimeout(3000);
  await expect(a.page).not.toHaveURL(/\/login/);
  const stored = await a.page.evaluate(() => localStorage.getItem("token"));
  expect(stored, "a fresh token was saved").not.toBe(expired);
  expect(stored).toBeTruthy();

  // a token signed by someone else: really out, and the login page tells why + fills in the name
  const forged = tokenFor(userIdOf(ana), now, now + 86400, "not-our-secret-at-all-123");
  const b = await openAs(browser, { ...ana, token: forged });
  await b.page.evaluate((email) => localStorage.setItem("lastLogin", email), ana.email);
  await b.page.reload();
  await expect(b.page).toHaveURL(/\/login/, { timeout: 20_000 });
  await expect(b.page.locator(".auth-why")).toContainText("401");
  await expect(b.page.locator("#email")).toHaveValue(ana.email);
  await closeAll(a.context, b.context);
});
