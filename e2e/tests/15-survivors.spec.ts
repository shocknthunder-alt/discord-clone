import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { API, api, closeAll, expectNoCrashes, openAs, openServer, openTextChannel, register, screenshotsOnFailure, serverWith } from "./helpers";

screenshotsOnFailure();
mkdirSync("explore", { recursive: true });

type SurvState = {
  mode: string | null;
  t: number;
  enemies: number;
  level: number;
  choosing: boolean;
  players: { uid: string; x: number; y: number; dead: boolean }[];
};
const state = (page: Page) => page.evaluate(() => (window as unknown as { __surv: () => SurvState }).__surv());
const giveXp = (page: Page, n: number) => page.evaluate((x) => (window as unknown as { __survXp: (n: number) => void }).__survXp(x), n);
const quiet = (page: Page) =>
  page.addInitScript(() => {
    localStorage.setItem("survMusic", "0");
    localStorage.setItem("survSfx", "0");
    // the old tests play the endless mode (missions have their own test)
    if (!localStorage.getItem("survMission")) localStorage.setItem("survMission", "false");
  });

test.describe("🧟 Шмиркленд", () => {
  test("сам: игра тече, ново ниво → карти, пауза, край → злато и класация; сървърът отказва глупости", async ({ browser }) => {
    test.setTimeout(90_000);
    const ana = await register("ana");
    const server = await serverWith(ana);
    const { textChannel } = await api(ana.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
    expect(textChannel.type).toBe("survivors");

    const a = await openAs(browser, ana);
    await quiet(a.page);
    await a.page.reload();
    await openServer(a.page, server.name);
    await openTextChannel(a.page, "шмиркленд");
    await expect(a.page.locator(".sv-menu")).toContainText("Шмиркленд");
    await expect(a.page.locator(".sv-hero")).toHaveCount(10);
    await expect(a.page.locator(".sv-hero.locked")).toHaveCount(7);
    await a.page.locator(".sv-menu").screenshot({ path: "explore/surv-menu.png" });

    // a curse → the gold multiplier goes up
    await a.page.locator(".sv-curse", { hasText: "Орда" }).click();
    await expect(a.page.locator(".sv-curse-sum")).toContainText("×1.30");

    await a.page.getByRole("button", { name: /Играй сам/ }).click();
    await expect(a.page.locator(".sv-canvas")).toBeVisible();
    await expect(a.page.locator(".sv-clock")).toBeVisible();
    await expect.poll(async () => (await state(a.page)).t, { timeout: 15_000 }).toBeGreaterThan(3);
    await expect.poll(async () => (await state(a.page)).enemies).toBeGreaterThan(5);

    // moving with the keyboard
    const before = (await state(a.page)).players[0]!;
    await a.page.keyboard.down("KeyD");
    await a.page.waitForTimeout(600);
    await a.page.keyboard.up("KeyD");
    expect((await state(a.page)).players[0]!.x).toBeGreaterThan(before.x + 40);

    // a level-up deals cards; "1" picks the first
    await giveXp(a.page, 30); // level 1 → 2 needs 25 (the curve of 2026-11-27)
    await expect(a.page.locator(".sv-card")).toHaveCount(3);
    await a.page.locator(".sv-game").screenshot({ path: "explore/surv-levelup.png" });
    await a.page.screenshot({ path: "explore/surv-cards.png" });
    await a.page.keyboard.press("Digit1");
    await expect(a.page.locator(".sv-card")).toHaveCount(0);
    await expect.poll(async () => (await state(a.page)).level).toBe(2);
    await expect(a.page.locator(".sv-xp")).toContainText("Ниво 2");

    // ⚙️ the settings panel (a hint points at it the first time); the ✨ slider for our own attacks can be dragged
    await expect(a.page.locator(".sv-hint-bubble")).toBeVisible();
    await a.page.locator(".sv-settings-btn").click();
    await expect(a.page.locator(".sv-hint-bubble")).toHaveCount(0);
    await expect(a.page.locator(".sv-settings")).toContainText("Качество");
    await a.page.screenshot({ path: "explore/surv-settings.png" });
    const fxa = a.page.locator(".sv-settings input[type=range]");
    const box = (await fxa.boundingBox())!;
    await a.page.mouse.move(box.x + box.width - 3, box.y + box.height / 2);
    await a.page.mouse.down();
    await a.page.mouse.move(box.x + 3, box.y + box.height / 2, { steps: 5 });
    await a.page.mouse.up();
    expect(Number(await fxa.inputValue())).toBeLessThan(0.2);
    await fxa.fill("1");
    await a.page.locator(".sv-settings button", { hasText: "Затвори" }).click();
    // the weapons / passives up top tell what they do on hover
    await a.page.locator(".sv-loadout .sv-slot").first().hover();
    await a.page.waitForTimeout(150);
    {
      // the hover box sits on the window, never cut off
      const TIP = a.page.locator(".sv-float-tip.sv-data-tip");
      await expect(TIP).toBeVisible();
    const vp = a.page.viewportSize()!;
    const bb = (await TIP.boundingBox())!;
    expect(bb.x).toBeGreaterThanOrEqual(0);
    expect(bb.y).toBeGreaterThanOrEqual(0);
    expect(bb.x + bb.width).toBeLessThanOrEqual(vp.width);
    expect(bb.y + bb.height).toBeLessThanOrEqual(vp.height);
    }
    await a.page.locator(".sv-game").screenshot({ path: "explore/surv-hud-tip.png" });
    await expect(a.page.locator(".sv-settings")).toHaveCount(0);

    // pause
    await a.page.keyboard.press("KeyP");
    await expect(a.page.locator(".sv-pause")).toBeVisible();
    // the pause screen has the settings too
    await expect(a.page.locator(".sv-pause .sv-pause-settings")).toContainText("Качество");
    const tPaused = (await state(a.page)).t;
    await a.page.waitForTimeout(500);
    expect((await state(a.page)).t).toBeCloseTo(tPaused, 1);
    await a.page.getByRole("button", { name: /Продължи/ }).click();
    await a.page.waitForTimeout(2500);
    await a.page.locator(".sv-game").screenshot({ path: "explore/surv-playing.png" });

    // ✖ ends the game → saved
    // no ✖ in the bar any more: Esc → the pause screen → end the game
    await a.page.keyboard.press("Escape");
    await a.page.locator(".sv-pause button", { hasText: "Край на играта" }).click();
    await expect(a.page.locator(".sv-over")).toContainText("Край на играта");
    await expect(a.page.locator(".sv-over")).toContainText("🪙 +", { timeout: 10_000 });
    await expect(a.page.locator(".sv-record")).toBeVisible();
    await a.page.getByRole("button", { name: /Към менюто/ }).click();
    await a.page.locator(".sv-tabs button", { hasText: "Класация" }).click();
    await expect(a.page.locator(".sv-top li.me")).toContainText(ana.username);

    // the shop: gold is spent
    const lists = await api(ana.token, "GET", `/text-channels/${textChannel.id}/survivors`);
    expect(lists.solo.mine.games).toBe(1);

    // server sanity: impossible runs, unknown hero, a non-game channel
    const url = `/text-channels/${textChannel.id}/survivors/run`;
    const ok = { seconds: 60, kills: 100, level: 5, gold: 10, bosses: 0, coop: false, hero: "peyo", curses: [], season: 4 };
    // too-big numbers are cut down to the ceilings (the game and its items still count) — on another account
    const cut = await register("cut");
    await api(cut.token, "POST", "/servers/join", { inviteCode: server.inviteCode });
    const cutRun = await api(cut.token, "POST", url, { ...ok, kills: 999_999, gold: 99_999, bosses: 50, loot: [3] });
    expect(cutRun.profile.stats.kills).toBe(60 * 150 + 500);
    expect(cutRun.profile.stats.bosses).toBe(6);
    expect(cutRun.newItems).toHaveLength(1);
    await expect(api(ana.token, "POST", url, { ...ok, hero: "batman" })).rejects.toThrow();
    await expect(api(ana.token, "POST", `/text-channels/${textChannel.id}/survivors/buy`, { key: "revival" })).rejects.toThrow(); // 1500 gold
    await expect(api(ana.token, "POST", `/text-channels/${textChannel.id}/survivors/hero`, { hero: "peyo" })).rejects.toThrow(); // not for sale
    const { textChannels } = await api(ana.token, "GET", `/servers/${server.id}/channels`);
    const general = textChannels.find((c: { name: string }) => c.name === "general");
    await expect(api(ana.token, "POST", `/text-channels/${general.id}/survivors/run`, ok)).rejects.toThrow();
    // buying the cheapest upgrade works and takes the gold
    const goldBefore = lists.profile.gold as number;
    await api(ana.token, "POST", url, { ...ok, seconds: 600, kills: 1000, gold: 1000, bosses: 3 }); // enough for a purchase
    const after = await api(ana.token, "POST", `/text-channels/${textChannel.id}/survivors/buy`, { key: "health" });
    expect(after.profile.upgrades.health).toBe(1);
    // ⭐ glory opens only when the base upgrade is maxed
    await expect(api(ana.token, "POST", `/text-channels/${textChannel.id}/survivors/buy`, { key: "gHealth" })).rejects.toThrow();
    expect(after.profile.heroes).toContain("strahil"); // killed a boss → unlocked
    expect(after.profile.heroes).toContain("gitsa"); // survived 5 min
    expect(after.profile.gold).toBeGreaterThan(goldBefore);
    const refunded = await api(ana.token, "POST", `/text-channels/${textChannel.id}/survivors/refund`, {});
    expect(refunded.profile.upgrades.health).toBeUndefined();
    expect(refunded.profile.gold).toBe(after.profile.gold + 150);
    // achievements came with that run, skins: bought with gold / only from an achievement
    expect(refunded.profile.achievements).toEqual(expect.arrayContaining(["first", "boss1", "kills1000"]));
    const skinUrl = `/text-channels/${textChannel.id}/survivors/skin`;
    const withSkin = await api(ana.token, "POST", skinUrl, { hero: "peyo", skin: "night" });
    expect(withSkin.profile.skins).toContain("peyo:night");
    expect(withSkin.profile.gold).toBe(refunded.profile.gold - 400);
    await expect(api(ana.token, "POST", skinUrl, { hero: "peyo", skin: "gold" })).rejects.toThrow();
    await expect(api(ana.token, "POST", skinUrl, { hero: "batman", skin: "night" })).rejects.toThrow();

    expectNoCrashes(a.page);
    await closeAll(a.context);
  });

  test("кооп: дружина от двама, гостът вижда света на домакина и се движи, общо ниво → и двамата избират, 👁 зрител, домакинът спира", async ({ browser }) => {
    const ana = await register("ana");
    const bob = await register("bob");
    const carl = await register("carl");
    const server = await serverWith(ana, bob, carl);
    await api(ana.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });

    const a = await openAs(browser, ana, { viewport: { width: 1100, height: 760 } });
    const b = await openAs(browser, bob, { viewport: { width: 1100, height: 760 } });
    for (const x of [a, b]) {
      await quiet(x.page);
      await x.page.reload();
      await openServer(x.page, server.name);
      await openTextChannel(x.page, "шмиркленд");
    }

    await a.page.getByRole("button", { name: /Създай кооп игра/ }).click();
    await expect(a.page.locator(".sv-party.mine")).toContainText("Твоята дружина");
    await expect(b.page.locator(".sv-party")).toContainText(ana.username);
    await b.page.locator(".sv-party button", { hasText: "Влез" }).click();
    await expect(a.page.locator(".sv-party.mine .sv-party-member")).toHaveCount(2);
    await expect(b.page.locator(".sv-party.mine")).toContainText("Чакаме домакина");
    // bob changes hero in the lobby → ana sees it
    await b.page.locator(".sv-hero", { hasText: "Киро" }).click();
    await expect(a.page.locator(".sv-party.mine .sv-party-member", { hasText: bob.username })).toContainText("Киро Брейка");

    await a.page.getByRole("button", { name: /Започни \(2\)/ }).click();
    await expect(a.page.locator(".sv-canvas")).toBeVisible();
    await expect(b.page.locator(".sv-canvas")).toBeVisible();
    await expect.poll(async () => (await state(a.page)).mode).toBe("host");
    await expect.poll(async () => (await state(b.page)).mode).toBe("guest");
    // the guest gets snapshots: enemies and both players
    await expect.poll(async () => (await state(b.page)).enemies, { timeout: 15_000 }).toBeGreaterThan(3);
    await expect.poll(async () => (await state(b.page)).players.length).toBe(2);
    await expect(b.page.locator(".sv-mate")).toHaveCount(2);

    // the guest moves itself; the host's world follows
    const bobOnHost = async () => (await state(a.page)).players.find((p) => p.uid === bob.id)!;
    const start = await bobOnHost();
    await b.page.keyboard.down("KeyS");
    await b.page.waitForTimeout(800);
    await b.page.keyboard.up("KeyS");
    await expect.poll(async () => (await bobOnHost()).y).toBeGreaterThan(start.y + 60);

    // shared XP: one level-up → both get cards, the game waits for both
    await giveXp(a.page, 40); // level 1 → 2 needs 36 with two players (the steeper curve of 2026-11-27)
    await expect(a.page.locator(".sv-card").first()).toBeVisible();
    await expect(b.page.locator(".sv-card").first()).toBeVisible();
    await b.page.locator(".sv-game").screenshot({ path: "explore/surv-coop-guest-cards.png" });
    await a.page.locator(".sv-card").first().click();
    await expect(a.page.locator(".sv-wait")).toContainText(bob.username);
    const tWait = (await state(a.page)).t;
    // co-op doesn't stop while bob picks (he's shielded meanwhile)
    await expect.poll(async () => (await state(a.page)).t).toBeGreaterThan(tWait + 0.5);
    await b.page.locator(".sv-card").nth(1).click();
    await expect(b.page.locator(".sv-card")).toHaveCount(0);
    await expect.poll(async () => (await state(a.page)).choosing).toBe(false);
    await expect.poll(async () => (await state(b.page)).level).toBe(2);

    // 👁 carl watches from the lobby list
    const c = await openAs(browser, carl, { viewport: { width: 1000, height: 700 } });
    await quiet(c.page);
    await c.page.reload();
    await openServer(c.page, server.name);
    await openTextChannel(c.page, "шмиркленд");
    await c.page.locator(".sv-party button", { hasText: "Гледай" }).click();
    await expect.poll(async () => (await state(c.page)).mode).toBe("spec");
    await expect.poll(async () => (await state(c.page)).enemies, { timeout: 15_000 }).toBeGreaterThan(3);
    await expect(c.page.locator(".sv-spec")).toBeVisible();
    await a.page.waitForTimeout(1500);
    await a.page.locator(".sv-game").screenshot({ path: "explore/surv-coop-host.png" });
    await b.page.locator(".sv-game").screenshot({ path: "explore/surv-coop-guest.png" });

    // the host stops → everyone gets the end screen; both runs are saved as co-op
    // co-op: Esc opens the settings (the game can't stop) → leave
    await a.page.keyboard.press("Escape");
    await a.page.locator(".sv-settings button", { hasText: "Напусни играта" }).click();
    await expect(a.page.locator(".sv-over")).toBeVisible();
    await expect(b.page.locator(".sv-over")).toBeVisible({ timeout: 10_000 });
    await expect(c.page.locator(".sv-over")).toBeVisible({ timeout: 10_000 });
    await expect(b.page.locator(".sv-over")).toContainText("🪙 +", { timeout: 10_000 });
    const lists = await api(bob.token, "GET", `/text-channels/${(await api(ana.token, "GET", `/servers/${server.id}/channels`)).textChannels.find((x: { type: string }) => x.type === "survivors").id}/survivors`);
    expect(lists.coop.top.map((r: { userId: string }) => r.userId).sort()).toEqual([ana.id, bob.id].sort());

    for (const x of [a, b, c]) expectNoCrashes(x.page);
    await closeAll(a.context, b.context, c.context);
  });

  test("🎯 мисия: 5 капища → дарове от боговете → портал → великан → победа, нова карта, ᚱ руна", async ({ browser }) => {
    test.setTimeout(180_000);
    type W = {
      mission: boolean;
      altarsLeft: number;
      missionPhase: number;
      won: boolean;
      finalBoss: unknown;
      t: number;
      enemies: { type: string; dead: boolean }[];
      marks: { kind: number; x: number; y: number }[];
      players: { x: number; y: number; invulnT: number; runes: Record<string, number>; gifts: Record<string, number> }[];
      hurt: (e: unknown, d: number, p: unknown) => void;
    };
    const w = <T,>(page: Page, fn: (w: W) => T) => page.evaluate(`(${fn.toString()})(window.__survWorld())`) as Promise<T>;
    const clearCards = async (page: Page) => {
      for (let n = 0; n < 10 && (await page.locator(".sv-card").count()) > 0; n++) {
        await page.keyboard.press("Digit1");
        await page.waitForTimeout(250);
      }
    };
    const ana = await register("misia");
    const server = await serverWith(ana);
    const { textChannel } = await api(ana.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
    const a = await openAs(browser, ana);
    await quiet(a.page);
    await a.page.addInitScript(() => localStorage.setItem("survGfx2", "2d"));
    await a.page.reload();
    await openServer(a.page, server.name);
    await openTextChannel(a.page, "шмиркленд");
    // only the first map is open
    await expect(a.page.locator(".sv-map")).toHaveCount(7);
    await expect(a.page.locator(".sv-map.locked")).toHaveCount(6);
    await a.page.locator(".sv-modes button", { hasText: "Мисия" }).click();
    await a.page.getByRole("button", { name: /Играй сам/ }).click();
    await expect(a.page.locator(".sv-q.card-mission")).toContainText("0/5 капища");
    expect(await w(a.page, (x) => x.enemies.filter((e) => e.type === "altar").length)).toBe(5);

    // a sanctuary falls → the gods' cards
    await w(a.page, (x) => {
      x.players[0]!.invulnT = 999;
      x.hurt(x.enemies.find((e) => e.type === "altar"), 1e7, x.players[0]);
    });
    await expect(a.page.locator(".sv-card.gift").first()).toBeVisible();
    await expect(a.page.locator(".sv-card.gift").first()).toContainText("Дар от");
    await clearCards(a.page);
    expect(Object.keys(await w(a.page, (x) => x.players[0]!.gifts)).length).toBeGreaterThan(0);
    for (let k = 0; k < 4; k++) {
      await w(a.page, (x) => {
        const al = x.enemies.find((e) => e.type === "altar" && !e.dead);
        if (al) x.hurt(al, 1e7, x.players[0]);
      });
      await expect(a.page.locator(".sv-card").first()).toBeVisible();
      await clearCards(a.page);
    }
    // the portal → the giant
    await expect.poll(() => w(a.page, (x) => x.missionPhase)).toBe(1);
    await expect(a.page.locator(".sv-q.card-mission")).toContainText("Порталът се отвори");
    await w(a.page, (x) => {
      const m = x.marks.find((k) => k.kind === 7)!;
      x.players[0]!.x = m.x;
      x.players[0]!.y = m.y;
    });
    await expect
      .poll(async () => {
        await clearCards(a.page);
        return w(a.page, (x) => !!x.finalBoss);
      }, { timeout: 20_000 })
      .toBe(true);
    await expect(a.page.locator(".sv-boss")).toContainText("Великанът Балкан");
    await w(a.page, (x) => {
      x.t = Math.max(x.t, 200); // the server wants 1+ minute for a mission
      x.hurt(x.finalBoss, 1e9, x.players[0]);
    });
    await expect
      .poll(async () => {
        await clearCards(a.page);
        return a.page.locator(".sv-over").count();
      }, { timeout: 20_000 })
      .toBe(1);
    await expect(a.page.locator(".sv-over h2")).toContainText("Мисията е изпълнена");
    await expect(a.page.locator(".sv-unlock.ach", { hasText: "Великаноубиец" })).toBeVisible();
    const lists = await api(ana.token, "GET", `/text-channels/${textChannel.id}/survivors`);
    expect(lists.profile.missions).toEqual({ polyana: 1 });
    // the server doesn't believe a 10-second win
    const bad = await fetch(`${API}/api/text-channels/${textChannel.id}/survivors/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ana.token}` },
      body: JSON.stringify({ seconds: 10, kills: 5, level: 2, gold: 1, bosses: 0, coop: false, hero: "peyo", curses: [], map: "strandzha", mission: true, won: true }),
    });
    expect(bad.ok).toBe(true);
    expect((await api(ana.token, "GET", `/text-channels/${textChannel.id}/survivors`)).profile.missions).toEqual({ polyana: 1 });

    await a.page.getByRole("button", { name: "Към менюто" }).click();
    await expect(a.page.locator(".sv-map.locked")).toHaveCount(5); // 7 maps (season 2), Поляната won → Странджа opens

    // ᚱ a rune: bought → worn → the next game starts with a gift of Перун
    await a.page.locator(".sv-tabs button", { hasText: "Руни" }).click();
    await a.page.locator(".sv-rune", { hasText: "Перунова руна" }).getByRole("button", { name: /Купи/ }).click();
    await expect(a.page.locator(".sv-rune.on", { hasText: "Перунова руна" })).toBeVisible();
    await a.page.locator(".sv-tabs button", { hasText: "Игра" }).click();
    await a.page.locator(".sv-modes button", { hasText: "Безкрайно" }).click();
    await a.page.getByRole("button", { name: /Играй сам/ }).click();
    await expect.poll(() => w(a.page, (x) => x.players[0]!.runes.perun ?? 0)).toBe(1);
    expect(await w(a.page, (x) => x.mission)).toBe(false);
    expect(Object.keys(await w(a.page, (x) => x.players[0]!.gifts))).toHaveLength(1);
    expectNoCrashes(a.page);
    await closeAll(a.context);
  });

  test("🎒 предмети + ☠️ трудност: мисия → нова трудност и предмети, слагане, разглобяване, по-трудни врагове", async ({ browser }) => {
    test.setTimeout(120_000);
    const bo = await register("gear");
    const server = await serverWith(bo);
    const { textChannel } = await api(bo.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
    const url = `/text-channels/${textChannel.id}/survivors/run`;
    const base = { seconds: 600, kills: 900, level: 30, gold: 50, bosses: 2, coop: false, hero: "strahil", curses: [], wave: 20, map: "polyana", mission: true, season: 4 };
    // asks for difficulty 5 without having it: played as 0; a won mission opens 1, the loot comes back as items
    const r1 = await api(bo.token, "POST", url, { ...base, won: true, diff: 5, loot: [3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
    expect(r1.newDiff).toBe(1);
    expect(r1.profile.diffs).toEqual({ polyana: 1 });
    // cap: 100 a game — all 15 come home, the rarest first
    expect(r1.newItems).toHaveLength(15);
    expect(r1.newItems.filter((it: { r: number }) => it.r === 3)).toHaveLength(1);
    const legendary = r1.newItems.find((it: { r: number }) => it.r === 3);
    expect(legendary.s.length).toBeGreaterThanOrEqual(4);
    // difficulty 1 won → 2 opens, gold ×1.25
    const r2 = await api(bo.token, "POST", url, { ...base, won: true, diff: 1, loot: [] });
    expect(r2.newDiff).toBe(2);
    // (50 picked + 600/10) × 1.25 + the map's 500 × 1.25
    expect(r2.goldEarned).toBe(763);
    // put on: an armour fits anyone, a weapon only its hero
    let items = r2.profile.items as { id: string; b: string; r: number }[];
    // what drops is random: play a few more games until there is a weapon for Баткан and a ring
    for (let i = 0; i < 10 && !(items.some((it) => ["dvuraka", "kolan"].includes(it.b)) && items.some((it) => ["srebaren", "venchalen", "rubin", "pechat", "zmiya"].includes(it.b))); i++) {
      items = (await api(bo.token, "POST", url, { ...base, mission: false, loot: Array(14).fill(1) })).profile.items;
    }
    // any piece that isn't a weapon or a ring (10 kinds drop now) — and the slot it goes to
    const KIND: Record<string, string> = { kozhuh: "armor", elek: "armor", poyas: "armor", yamurluk: "armor", muska: "amulet", sinchets: "amulet", monista: "amulet", oko: "amulet", pero: "amulet", kalpak: "helmet", shlem: "helmet", kachulka: "helmet", naplechnitsi: "shoulders", valcha: "shoulders", pelerina: "shoulders", kovashki: "gloves", pleteni: "gloves", strelets: "gloves", poturi: "pants", benevretsi: "pants", shalvari: "pants", botushi: "boots", bivolski: "boots", krilati: "boots" };
    const armor = items.find((it) => KIND[it.b])!;
    const armorSlot = KIND[armor.b]!;
    const weapon = items.find((it) => ["dvuraka", "kolan"].includes(it.b))!;
    const eq = await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/equip`, { hero: "peyo", slot: armorSlot, item: armor.id });
    expect(eq.profile.gear.peyo[armorSlot]).toBe(armor.id);
    await expect(api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/equip`, { hero: "peyo", slot: "weapon", item: weapon.id })).rejects.toThrow();
    await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/equip`, { hero: "strahil", slot: "weapon", item: weapon.id });
    // a ring goes on either finger, never on both
    const ring = items.find((it) => ["srebaren", "venchalen", "rubin", "pechat", "zmiya"].includes(it.b));
    if (ring) {
      await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/equip`, { hero: "peyo", slot: "ring1", item: ring.id });
      const both = await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/equip`, { hero: "peyo", slot: "ring2", item: ring.id });
      expect(both.profile.gear.peyo.ring2).toBe(ring.id);
      expect(both.profile.gear.peyo.ring1).toBeUndefined();
      await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/equip`, { hero: "peyo", slot: "ring2", item: null });
    }
    // ♻️ a worn item is never recycled; taken off, it is: dust up, item gone
    const refused = await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/salvage`, { items: [armor.id] });
    expect(refused.profile.items.some((it: { id: string }) => it.id === armor.id)).toBe(true);
    await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/equip`, { hero: "peyo", slot: armorSlot, item: null });
    const before = (await api(bo.token, "GET", `/text-channels/${textChannel.id}/survivors`)).profile;
    const sv = await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/salvage`, { items: [armor.id] });
    expect(sv.profile.dust).toBeGreaterThan(before.dust ?? 0);
    expect(sv.profile.gold).toBe(before.gold);
    expect(sv.profile.items.some((it: { id: string }) => it.id === armor.id)).toBe(false);
    expect(sv.profile.gear.peyo?.[armorSlot]).toBeUndefined();

    // dress Баткан in everything that fits (the look shows on the hero)
    const all = (await api(bo.token, "GET", `/text-channels/${textChannel.id}/survivors`)).profile.items as { id: string; b: string }[];
    const used = new Set<string>();
    for (const it of all) {
      const k = KIND[it.b] ?? (["srebaren", "venchalen", "rubin", "pechat", "zmiya"].includes(it.b) ? (used.has("ring1") ? "ring2" : "ring1") : ["dvuraka", "kolan"].includes(it.b) ? "weapon" : null);
      if (!k || used.has(k)) continue;
      used.add(k);
      await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/equip`, { hero: "strahil", slot: k, item: it.id });
    }

    // ⚒️ crafting: not enough dust → refused; recycle a pile (keep what Баткан wears), then craft a ring for 16
    await expect(api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/craft`, { hero: "strahil", kind: "ring", tier: 2 })).rejects.toThrow();
    const keep = new Set(Object.values(((await api(bo.token, "GET", `/text-channels/${textChannel.id}/survivors`)).profile.gear.strahil ?? {}) as Record<string, string>));
    const pile = all.filter((it) => !keep.has(it.id)).slice(0, 30).map((it) => it.id);
    let prof = (await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/salvage`, { items: pile })).profile;
    for (let i = 0; i < 8 && prof.dust < 16; i++) {
      await api(bo.token, "POST", url, { ...base, mission: false, loot: Array(14).fill(3) });
      const p2 = (await api(bo.token, "GET", `/text-channels/${textChannel.id}/survivors`)).profile;
      const k2 = new Set(Object.values((p2.gear.strahil ?? {}) as Record<string, string>));
      prof = (await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/salvage`, { items: p2.items.filter((it: { id: string }) => !k2.has(it.id)).map((it: { id: string }) => it.id) })).profile;
    }
    const cr = await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/craft`, { hero: "strahil", kind: "ring", tier: 0 });
    expect(["srebaren", "venchalen", "rubin", "pechat", "zmiya"]).toContain(cr.item.b);
    expect(cr.profile.dust).toBe(prof.dust - 16);
    // 🏪 forging for gold: dust stays, gold goes (or refused without enough)
    {
      const g0 = cr.profile.gold as number;
      const want = 600 * (1 + 0.2 * Math.max(0, ...Object.values((cr.profile.diffs ?? {}) as Record<string, number>)));
      if (g0 >= want) {
        const cg = await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/craft`, { hero: "strahil", kind: "ring", tier: 0, pay: "gold" });
        expect(cg.profile.gold).toBe(g0 - Math.round(want));
        expect(cg.profile.dust).toBe(cr.profile.dust);
      } else await expect(api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/craft`, { hero: "strahil", kind: "ring", tier: 0, pay: "gold" })).rejects.toThrow();
    }

    // 🔒 a run saved while an item is put on at the same moment: nothing is lost (one change at a time per person)
    {
      const p0 = (await api(bo.token, "GET", `/text-channels/${textChannel.id}/survivors`)).profile;
      const free = p0.items.find((it: { id: string; b: string }) => !Object.values(p0.gear.peyo ?? {}).includes(it.id) && KIND[it.b]);
      const openBefore = p0.diffs.polyana;
      await Promise.all([
        api(bo.token, "POST", url, { ...base, won: true, diff: openBefore, loot: [1, 1] }),
        ...(free ? [api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/equip`, { hero: "peyo", slot: KIND[free.b], item: free.id })] : []),
        api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/salvage`, { items: [] }),
      ]);
      const p1 = (await api(bo.token, "GET", `/text-channels/${textChannel.id}/survivors`)).profile;
      expect(p1.diffs.polyana).toBe(openBefore + 1);
      if (free) expect(p1.gear.peyo[KIND[free.b]]).toBe(free.id);
      // a worn item is never recycled, even if asked
      if (free) {
        const p2 = (await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/salvage`, { items: [free.id] })).profile;
        expect(p2.items.some((it: { id: string }) => it.id === free.id)).toBe(true);
        await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/equip`, { hero: "peyo", slot: KIND[free.b], item: null });
      }
    }

    // 🐾 a pet: bought (gold), it comes along
    const pet = await api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/pet`, { pet: "svraka" });
    expect(pet.profile.pets).toEqual(["svraka"]);
    expect(pet.profile.pet).toBe("svraka");
    await expect(api(bo.token, "POST", `/text-channels/${textChannel.id}/survivors/pet`, { pet: "dragon9" })).rejects.toThrow();

    // the game: difficulty 2 picked → harder world, bosses know 2 more spells, the gear is worn
    const b = await openAs(browser, bo);
    await quiet(b.page);
    await openServer(b.page, server.name);
    await openTextChannel(b.page, "шмиркленд");
    await b.page.locator(".sv-tabs button", { hasText: "Снаряжение" }).click();
    // 10 slots around the hero; Пейо has nothing on (his armour was broken down), Баткан his weapon
    await expect(b.page.locator(".sv-doll-slot")).toHaveCount(10);
    await expect(b.page.locator(".sv-doll-slot:not(.empty)")).toHaveCount(0);
    await expect(b.page.locator(".sv-doll-slot.empty .sl-icon")).toHaveCount(10);
    await b.page.locator(".sv-doll").screenshot({ path: "explore/surv-slot-icons.png" });
    await b.page.locator(".sv-gear-heroes button").nth(4).click();
    await expect(b.page.locator(".sv-doll-slot:not(.empty)")).toHaveCount(used.size);
    await expect(b.page.locator(".sv-doll-slot.s-weapon")).not.toHaveClass(/empty/);
    // hover an item → its details (no buttons); click → pinned with the buttons
    await b.page.locator(".poe-cell").nth(1).hover();
    await expect(b.page.locator(".poe-pop:not(.pinned) .poe-tip")).toBeVisible();
    await b.page.screenshot({ path: "explore/surv-gear-hover2.png" });
    await b.page.mouse.move(5, 5);
    await expect(b.page.locator(".poe-pop")).toHaveCount(0);
    // click an item → its details right under it
    await b.page.locator(".poe-cell").first().click();
    await expect(b.page.locator(".poe-pop .poe-tip")).toBeVisible();
    await b.page.screenshot({ path: "explore/surv-gear-hover.png" });
    await b.page.locator(".poe-pop button", { hasText: "✕" }).click();
    // a worn piece: click it on the hero → "Свали"; then drag it back on
    await b.page.locator(".sv-doll-slot.s-weapon").click();
    await b.page.locator(".poe-pop button", { hasText: "Свали" }).click();
    await expect(b.page.locator(".sv-doll-slot.s-weapon")).toHaveClass(/empty/);
    const weaponCell = b.page.locator(".poe-cell", { has: b.page.locator("img") }).filter({ hasNot: b.page.locator(".poe-worn") });
    await b.page.locator(".sv-doll-slot.s-weapon").click(); // pick the slot → the bag shows weapons only
    await weaponCell.first().dragTo(b.page.locator(".sv-doll-slot.s-weapon"));
    await expect(b.page.locator(".sv-doll-slot.s-weapon")).not.toHaveClass(/empty/);
    await b.page.locator(".sv-gear").screenshot({ path: "explore/surv-gear.png" });
    // ♻️ the recycling part: mark all of a rarity
    await b.page.locator(".sv-gear-tabs button", { hasText: "Рециклиране" }).click();
    await expect(b.page.locator(".sv-recycle")).toBeVisible();
    await b.page.locator(".sv-recycle .sv-rar-btn:not([disabled])").first().click();
    await expect(b.page.locator(".sv-recycle-bar")).not.toContainText("Избрани: 0");
    await b.page.screenshot({ path: "explore/surv-recycle.png" });
    // ⚒️ the forge
    await b.page.locator(".sv-gear-tabs button", { hasText: "Ковачница" }).click();
    await expect(b.page.locator(".sv-forge .sv-tier")).toHaveCount(3);
    await b.page.screenshot({ path: "explore/surv-craft.png" });
    // pay with dust or gold: a choice of its own, the prices follow it
    await b.page.locator(".sv-forge-pay button", { hasText: "Злато" }).click();
    await expect(b.page.locator(".sv-forge .sv-tier .sv-big").first()).toContainText("🪙");
    await b.page.screenshot({ path: "explore/surv-craft-gold.png" });
    await b.page.locator(".sv-forge-pay button", { hasText: "Прах" }).click();
    await expect(b.page.locator(".sv-forge .sv-tier .sv-big").first()).toContainText("✨");
    await b.page.locator(".sv-gear-tabs button", { hasText: "Екипировка" }).click();
    // 📖 the guide: every combo and evolution
    await b.page.locator(".sv-tabs button", { hasText: "Наръчник" }).click();
    await expect(b.page.locator(".sv-guide-card")).toHaveCount(10 + 19);
    await b.page.screenshot({ path: "explore/surv-guide.png" });
    await b.page.locator(".sv-guide-card", { hasText: "Тебешири в три цвята" }).scrollIntoViewIfNeeded();
    await b.page.screenshot({ path: "explore/surv-guide2.png" });
    await b.page.locator(".sv-tabs button", { hasText: "Игра" }).click();
    await b.page.locator(".sv-hero").nth(4).click().catch(() => {});
    await b.page.locator(".sv-diff", { hasText: "2" }).click();
    await expect(b.page.locator(".sv-diff-info")).toContainText("Трудно II");
    await b.page.getByRole("button", { name: /Играй сам/ }).click();
    const W = (fn: string) => b.page.evaluate(`(${fn})(window.__survWorld())`);
    await expect.poll(() => W("(w) => w.diff")).toBe(2);
    expect(await W("(w) => Object.keys(w.players[0].gear).length")).toBeGreaterThan(0);
    // 🐾 the magpie flies to a far gem and sends it to you
    expect(await W("(w) => w.players[0].pet && w.players[0].pet.k")).toBe("svraka");
    await W("(w) => { const p = w.players[0]; w.gems.push({ x: p.x + 450, y: p.y, k: 0, v: 1, mag: false, sp: 0 }); window.__petGem = w.gems[w.gems.length - 1]; }");
    await expect.poll(() => b.page.evaluate(() => (window as unknown as { __petGem: { mag: boolean } }).__petGem.mag), { timeout: 8000 }).toBe(true);
    // 📦 the mimic: chests come out of it
    expect(await W("(w) => { const p = w.players[0]; const m = w.spawn(\"mimic\", p.x + 300, p.y, { boss: true, hp: 5 }); const n = w.gems.length; w.hurt(m, 999, p); return w.gems.slice(n).filter((g) => g.k === 6).length; }")).toBeGreaterThanOrEqual(4);
    // 🔥 after level 25 the horde is tougher
    expect(await W("(w) => { const a = w.hpMul(); w.level = 35; const b2 = w.hpMul(); w.level = 1; return b2 / a; }")).toBeCloseTo(1.4, 1);
    // 🏷️ items on the ground with their labels
    await W("(w) => { const p = w.players[0]; for (let r = 0; r < 4; r++) w.gems.push({ x: p.x - 150 + r * 100, y: p.y + 120, k: 10 + r, v: r, mag: false, sp: 0 }); }");
    await b.page.waitForTimeout(400);
    await b.page.locator(".sv-canvas").screenshot({ path: "explore/surv-loot.png" });
    for (let n = 0; n < 10 && (await b.page.locator(".sv-card").count()) > 0; n++) {
      await b.page.keyboard.press("Digit1");
      await b.page.waitForTimeout(250);
    }
    await W("(w) => { const p = w.players[0]; w.gems.length = 0; for (const e of w.enemies) e.dead = true; w.spawn(\"mimic\", p.x + 160, p.y - 60, { boss: true, hp: 99999 }); }");
    await b.page.waitForTimeout(500);
    await b.page.locator(".sv-canvas").screenshot({ path: "explore/surv-mimic.png" });
    // 💬 the skill line
    await W("(w) => { const p = w.players[0]; p.skillCd = 0; w.castSkill(p); }");
    await b.page.waitForTimeout(600);
    await b.page.locator(".sv-canvas").screenshot({ path: "explore/surv-quote.png" });
    expect(await W("(w) => { const p = w.players[0]; const b = w.spawn(\"karak\", p.x + 400, p.y, { boss: true, hp: 99999 }); return b.moves.length; }")).toBe(4);
    expectNoCrashes(b.page);
    await closeAll(b.context);
  });
});
