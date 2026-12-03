-- 🌱 Шмиркленд season 2, part 2 (2026-12-03, owner): difficulties and won missions start over too
-- (three new maps are woven in between the old ones, so everyone walks the new path from Поляната).
UPDATE "SurvivorProfile" SET "extra" = ("extra" - 'diffs' - 'missions') WHERE "extra" ? 'diffs' OR "extra" ? 'missions';
