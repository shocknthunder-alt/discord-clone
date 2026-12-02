import { expect, test } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";

// 🧹 Баба Кривоноска + 🎒 Торбалан: every spell of theirs runs, pictures (on demand: SURV_NEWBOSS=1 npm test -- tests/94)
test.skip(!process.env.SURV_NEWBOSS, "pictures only on demand");

test("Баба Кривоноска and Торбалан", async ({ browser }) => {
  test.setTimeout(180_000);
  const u = await register("newboss");
  const server = await serverWith(u);
  await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const a = await openAs(browser, u);
  const errors: string[] = [];
  a.page.on("pageerror", (e) => errors.push(String(e)));
  await a.page.addInitScript(() => {
    localStorage.setItem("survMusic", "0");
    localStorage.setItem("survSfx", "0");
    localStorage.setItem("survMission", "false");
    localStorage.setItem("survGfx2", "2d");
  });
  await a.page.setViewportSize({ width: 1400, height: 900 });
  await a.page.reload();
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмиркленд");
  await a.page.getByRole("button", { name: /Играй сам/ }).click();
  await expect(a.page.locator(".sv-canvas")).toBeVisible();
  await a.page.waitForTimeout(1500);
  const W = <T,>(fn: string) => a.page.evaluate(`(${fn})(window.__survWorld())`) as Promise<T>;
  const shot = (n: string) => a.page.locator(".sv-canvas").screenshot({ path: `explore/surv-${n}.png` });
  const spawn = (type: string, move: string) =>
    W(`(w) => {
      const p = w.players[0];
      p.invulnT = 0;
      p.hp = p.maxHp = 1e7;
      for (const e of w.enemies) e.dead = true;
      w.projs.length = 0;
      w.marks.length = 0;
      const b = w.spawn("${type}", p.x + 230, p.y, { boss: true, hp: 1e9 });
      b.moves = ["${move}"];
      b.exT = 0.2;
      b.lastCast = -99;
      w.boss = b;
      window.__b = b;
    }`);

  await spawn("babakriva", "broom");
  await a.page.waitForTimeout(600);
  await shot("baba");
  await expect.poll(() => W<boolean>(`(w) => !!window.__b.ride`), { timeout: 4000 }).toBe(true);
  await a.page.waitForTimeout(900);
  await shot("baba-broom");
  await spawn("babakriva", "jars");
  await expect.poll(() => W<number>(`(w) => w.marks.filter((m) => m.kind === 15).length`), { timeout: 4000 }).toBeGreaterThan(3);
  await a.page.waitForTimeout(500);
  await shot("baba-jars");
  await expect.poll(() => W<number>(`(w) => w.marks.filter((m) => m.kind === 16).length`), { timeout: 4000 }).toBeGreaterThan(0);
  await shot("baba-brine");
  await spawn("babakriva", "hoe");
  await expect.poll(() => W<number>(`(w) => w.marks.filter((m) => m.kind === 17).length`), { timeout: 4000 }).toBe(1);
  await a.page.waitForTimeout(500);
  await shot("baba-hoe");

  await spawn("torbalan", "sack");
  await W(`(w) => { const p = w.players[0]; window.__b.x = p.x + 120; window.__b.ai = 99; }`);
  await a.page.waitForTimeout(500);
  await shot("torbalan");
  await expect.poll(() => W<number>(`(w) => w.players[0].bagT`), { timeout: 5000 }).toBeGreaterThan(0);
  await shot("torbalan-sack");
  await expect.poll(() => W<number>(`(w) => w.players[0].bagT`), { timeout: 5000 }).toBe(0);
  await spawn("torbalan", "hops");
  await expect.poll(() => W<number>(`(w) => window.__b.z || 0`), { timeout: 5000 }).toBeGreaterThan(30);
  await shot("torbalan-hop");
  // the ults
  for (const [type, kind] of [["babakriva", "rockfall"], ["torbalan", "dark"]]) {
    await spawn(type!, "quake");
    await W(`(w) => { const b = window.__b; b.phase = 3; b.ultT = 0; b.invT = 0; b.exT = 99; }`);
    await expect.poll(() => W<string | null>(`(w) => window.__b.ult && window.__b.ult.k`), { timeout: 5000 }).toBe(kind);
    await expect.poll(() => W<number>(`(w) => window.__b.ult ? window.__b.ult.cast : -1`), { timeout: 5000 }).toBeLessThanOrEqual(0);
    await a.page.waitForTimeout(1200);
    await shot(`ult-${type}`);
  }
  expect(errors).toEqual([]);
  await closeAll(a.context);
});
