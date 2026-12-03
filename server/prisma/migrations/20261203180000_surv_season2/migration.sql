-- 🌱 Шмиркленд season 2 (2026-12-03, owner): everyone's items start over.
-- Items, what the heroes wear and the forging dust are cleared; gold, shop upgrades, heroes, skins, runes,
-- pets, talents, difficulties and achievements stay.
UPDATE "SurvivorProfile" SET "extra" = ("extra" - 'items' - 'gear' - 'dust') WHERE "extra" ? 'items' OR "extra" ? 'gear' OR "extra" ? 'dust';
