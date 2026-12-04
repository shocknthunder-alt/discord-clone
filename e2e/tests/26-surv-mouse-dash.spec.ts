import { expect, test } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";

// 🖱 (2026-12-04) walking with the LEFT button held + a RIGHT click = a dash, and the hero keeps walking
// (a second button sends no pointerdown, so the dash used to be lost and players had to stop to dash)
test("mouse: hold left to walk, right click dashes without stopping", async ({ browser }) => {
  test.setTimeout(120_000);
  const u = await register("mdash");
  const server = await serverWith(u);
  await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const a = await openAs(browser, u);
  await a.page.addInitScript(() => {
    localStorage.setItem("survMusic", "0");
    localStorage.setItem("survSfx", "0");
    localStorage.setItem("survMission", "false");
    localStorage.setItem("survGfx2", "2d");
    localStorage.setItem("survMouseMove", "hold");
  });
  await a.page.reload();
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмиркленд");
  await a.page.getByRole("button", { name: /Играй сам/ }).click();
  await expect(a.page.locator(".sv-canvas")).toBeVisible();
  await a.page.waitForTimeout(1200);
  const W = <T,>(fn: string) => a.page.evaluate(`(${fn})(window.__survWorld())`) as Promise<T>;
  await W(`(w) => { const p = w.players[0]; p.dashCd = 0; p.invulnT = 999; }`);
  const box = (await a.page.locator(".sv-canvas").boundingBox())!;
  // walk to the right with the left button held
  await a.page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2);
  await a.page.mouse.down({ button: "left" });
  await a.page.waitForTimeout(400);
  const x0 = await W<number>(`(w) => w.players[0].x`);
  // right click while still holding the left one
  await a.page.mouse.down({ button: "right" });
  await a.page.waitForTimeout(60);
  await a.page.mouse.up({ button: "right" });
  await a.page.waitForTimeout(80);
  expect(await W<number>(`(w) => w.players[0].dashCd`)).toBeGreaterThan(0);
  // still walking (the left button is still down)
  await a.page.waitForTimeout(500);
  const x1 = await W<number>(`(w) => w.players[0].x`);
  expect(x1 - x0).toBeGreaterThan(150);
  const x2a = x1;
  await a.page.waitForTimeout(300);
  expect((await W<number>(`(w) => w.players[0].x`)) - x2a).toBeGreaterThan(30);
  await a.page.mouse.up({ button: "left" });
  await closeAll(a.context);
});
