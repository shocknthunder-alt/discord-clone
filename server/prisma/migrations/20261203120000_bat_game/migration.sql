-- 🦇 Шмирколет: give every existing server a ready-made channel. Scores live in "MatchScore" (mode "bat").
INSERT INTO "TextChannel" ("id", "name", "serverId", "position", "type", "createdAt")
SELECT
    'btc' || substr(md5(random()::text || s."id"), 1, 22),
    'шмирколет',
    s."id",
    COALESCE((SELECT MAX(t."position") + 1 FROM "TextChannel" t WHERE t."serverId" = s."id"), 0),
    'bat',
    CURRENT_TIMESTAMP
FROM "Server" s;
