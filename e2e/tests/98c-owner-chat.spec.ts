import { test } from "@playwright/test";
import { closeAll, sendMessage, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";
test.skip(!process.env.VOICE_IDLE, "VOICE_IDLE=1");
test("празен чат с много съобщения на собственика: процесор", async ({ browser }) => {
  const ana = await register("ana");
  const server = await serverWith(ana);
  const a = await openAs(browser, ana);
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "general");
  // other people in between, so each owner message gets its own name header
  for (let i = 0; i < 40; i++) {
    await sendMessage(a.page, `съобщение ${i}`);
    await a.page.waitForTimeout(80);
  }
  await a.page.mouse.click(5, 5);
  await a.page.waitForTimeout(3000);
  const n = await a.page.locator(".owner-name-text").count();
  const cdp = await a.context.newCDPSession(a.page);
  await cdp.send("Performance.enable");
  const get = async () => (await cdp.send("Performance.getMetrics")).metrics;
  const v = (m: { name: string; value: number }[], k: string) => m.find((x) => x.name === k)!.value;
  const m0 = await get();
  await a.page.waitForTimeout(20_000);
  const m1 = await get();
  const dt = v(m1, "Timestamp") - v(m0, "Timestamp");
  const pct = (k: string) => ((100 * (v(m1, k) - v(m0, k))) / dt).toFixed(1);
  console.log(`owner names=${n} cpu=${pct("TaskDuration")}% style=${pct("RecalcStyleDuration")}% layout=${pct("LayoutDuration")}%`);
  await closeAll(a.context);
});
