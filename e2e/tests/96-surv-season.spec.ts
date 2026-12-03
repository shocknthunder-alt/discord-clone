import { expect, test } from "@playwright/test";
import { api, dbQuery, register, serverWith } from "./helpers";

/**
 * 🌱 (2026-12-03) A profile from an older season is cleared the first time the server reads it: items, gear, dust,
 * gold, shop upgrades, pets, difficulties, missions — heroes, skins, achievements, runes stay; a backup goes to AppConfig.
 */
test("стар профил от минал сезон → изчистен при първото четене, с резервно копие", async () => {
  const u = await register("season");
  const server = await serverWith(u);
  const { textChannel } = await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const old = {
    items: [{ id: "x1", b: "kosa", r: 3, d: 4, s: [] }],
    gear: { peyo: { weapon: "x1" } },
    dust: 500,
    pets: ["svraka"],
    pet: "svraka",
    petXp: { svraka: 900 },
    diffs: { polyana: 5 },
    missions: { polyana: 3 },
    achievements: ["first"],
    runes: { zlato: 2 },
    equipped: ["zlato"],
    talents: { peyo: { W1: 3 } },
    heroXp: { peyo: 5000 },
    skins: [],
  };
  await dbQuery(
    `INSERT INTO "SurvivorProfile" ("userId", gold, upgrades, heroes, stats, extra, "updatedAt") VALUES ($1, 12345, $2::jsonb, '[]'::jsonb, '{}'::jsonb, $3::jsonb, NOW())`,
    [u.id, JSON.stringify({ might: 3, health: 2 }), JSON.stringify(old)],
  );
  const lists = await api(u.token, "GET", `/text-channels/${textChannel.id}/survivors`);
  const p = lists.profile;
  expect(p.gold).toBe(0);
  expect(p.upgrades).toEqual({});
  expect(p.items ?? []).toHaveLength(0);
  expect(p.pets ?? []).toHaveLength(0);
  expect(p.pet ?? null).toBeNull();
  expect(p.dust ?? 0).toBe(0);
  expect(p.diffs ?? {}).toEqual({});
  expect(p.missions ?? {}).toEqual({});
  expect(p.runes ?? {}).toEqual({});
  expect(p.talents ?? {}).toEqual({});
  const [row] = await dbQuery<{ extra: Record<string, unknown> }>(`SELECT extra FROM "SurvivorProfile" WHERE "userId" = $1`, [u.id]);
  expect(row!.extra.season).toBe(4);
  const [bak] = await dbQuery<{ value: string }>(`SELECT value FROM "AppConfig" WHERE key = $1`, [`survSeasonBak:4:${u.id}`]);
  expect(JSON.parse(bak!.value).gold).toBe(12345);
  // a second read changes nothing more; gold earned now stays
  const run = await api(u.token, "POST", `/text-channels/${textChannel.id}/survivors/run`, { seconds: 60, kills: 50, level: 3, gold: 10, bosses: 0, coop: false, hero: "peyo", curses: [], season: 4 });
  expect(run.profile.gold).toBeGreaterThan(0);
  const again = await api(u.token, "GET", `/text-channels/${textChannel.id}/survivors`);
  expect(again.profile.gold).toBe(run.profile.gold);
});
