import { useCallback, useEffect, useRef, useState } from "react";
import { http } from "../../api/http";
import { tr, useLang } from "../../i18n";
import { useAuthStore } from "../../store/authStore";
import { BAT_SKINS, type BatSkinId, type BatWalletDTO } from "@discord-clone/shared";
import { drawFlyer } from "./flyers";
import { BIOME_NAMES, BIOME_NAMES_EN, BatGame, GOLD_SLOW_S, GOLD_VALUE, SHIELD_EVERY, STEP, biomeOf } from "./engine";
import { BatRenderer } from "./render";
import { batAudio } from "./audio";
import "./bat.css";

/**
 * 🦇 Шмирколет — channels of type "bat". A cute little bat flies through the night; Space / click /
 * tap = a wing beat. Fixed-step engine (engine.ts), canvas renderer (render.ts), its own music
 * (audio.ts). The server keeps everyone's best per server; friends' best flights show up as name
 * tags on the gates where they ended.
 */

interface Row {
  userId: string;
  username: string;
  avatarUrl: string | null;
  best: number;
  fireflies: number;
  games: number;
}
interface Lists {
  top: Row[];
  mine: { best: number; fireflies: number; games: number } | null;
  /** ✦ the firefly wallet + skins (servers older than 2026-12-03 don't send it) */
  wallet?: BatWalletDTO;
}

type Phase = "menu" | "play" | "paused" | "over";

const LS_MUSIC = "batMusic";
const LS_VOL = "batMusicVol";
const LS_SFX = "batSfx";

function readBool(key: string, def: boolean) {
  const v = localStorage.getItem(key);
  return v === null ? def : v === "1";
}

function isTyping(el: EventTarget | null) {
  const e = el as HTMLElement | null;
  if (!e) return false;
  if (e.isContentEditable) return true;
  const tag = e.tagName;
  return (tag === "INPUT" && (e as HTMLInputElement).type !== "range") || tag === "TEXTAREA" || tag === "SELECT";
}

function layerFor(game: BatGame) {
  if (game.state === "ready") return 0;
  const s = game.score;
  return s < 4 ? 1 : s < 10 ? 2 : s < 25 ? 3 : 4;
}

export function BatGameView({ channelId }: { channelId: string }) {
  const me = useAuthStore((s) => s.user);
  const en = useLang() === "en";
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<BatGame>(new BatGame());
  const rendererRef = useRef<BatRenderer | null>(null);
  const phaseRef = useRef<Phase>("menu");
  const overAtRef = useRef(0);
  const listsRef = useRef<Lists | null>(null);
  const [phase, setPhaseState] = useState<Phase>("menu");
  const [lists, setLists] = useState<Lists | null>(null);
  const [result, setResult] = useState<{ score: number; fireflies: number; record: boolean; biome: number; saved: boolean } | null>(null);
  const [music, setMusic] = useState(() => readBool(LS_MUSIC, true));
  const [vol, setVol] = useState(() => Number(localStorage.getItem(LS_VOL) ?? 45));
  const [sfx, setSfx] = useState(() => readBool(LS_SFX, true));
  const [wallet, setWallet] = useState<BatWalletDTO | null>(null);
  const [shop, setShop] = useState(false);
  const [help, setHelp] = useState(false);
  const [buying, setBuying] = useState<BatSkinId | null>(null);
  const [shopErr, setShopErr] = useState("");
  const skin: BatSkinId = wallet?.skin ?? "rooster";
  useEffect(() => {
    if (rendererRef.current) rendererRef.current.skin = skin;
  }, [skin]);
  const chooseSkin = useCallback(
    (id: BatSkinId) => {
      setBuying(id);
      setShopErr("");
      http
        .post<{ wallet: BatWalletDTO }>(`/api/text-channels/${channelId}/bat/skin`, { skin: id })
        .then((r) => setWallet(r.data.wallet))
        .catch(() => setShopErr(tr("Не стана — опитай пак.", "That didn't work — try again.")))
        .finally(() => setBuying(null));
    },
    [channelId],
  );

  const shopRef = useRef(false);
  shopRef.current = shop || help;
  const skinRef = useRef<BatSkinId>("rooster");
  skinRef.current = skin;
  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  const best = lists?.mine?.best ?? 0;

  /** Friends' (and my) best flights as name tags on those gates. */
  const applyMarkers = useCallback(
    (game: BatGame, l: Lists | null) => {
      if (!l) return;
      const marks = l.top
        .filter((r) => r.userId !== me?.id)
        .slice(0, 8)
        .map((r) => ({ score: r.best, label: `${r.username} ${r.best}`, mine: false }));
      if (l.mine?.best) marks.push({ score: l.mine.best, label: `${en ? "Best" : "Рекорд"} ${l.mine.best}`, mine: true });
      game.setMarkers(marks);
    },
    [me?.id, en],
  );

  // the top list
  useEffect(() => {
    let alive = true;
    http
      .get<Lists>(`/api/text-channels/${channelId}/bat`)
      .then((r) => {
        if (!alive) return;
        listsRef.current = r.data;
        setLists(r.data);
        if (r.data.wallet) setWallet(r.data.wallet);
        gameRef.current.best = r.data.mine?.best ?? 0;
        applyMarkers(gameRef.current, r.data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [channelId, applyMarkers]);

  // sound settings
  useEffect(() => {
    batAudio.setMusic(music, vol / 100);
    batAudio.sfxOn = sfx;
    localStorage.setItem(LS_MUSIC, music ? "1" : "0");
    localStorage.setItem(LS_VOL, String(vol));
    localStorage.setItem(LS_SFX, sfx ? "1" : "0");
  }, [music, vol, sfx]);
  useEffect(() => () => batAudio.dispose(), []);

  const submit = useCallback(
    (game: BatGame) => {
      const score = game.score;
      const fireflies = game.fireflies;
      const prevBest = listsRef.current?.mine?.best ?? 0;
      setResult({ score, fireflies, record: score > 0 && score > prevBest, biome: biomeOf(score), saved: false });
      http
        .post<Lists & { record: boolean }>(`/api/text-channels/${channelId}/bat/score`, { score, fireflies, durationMs: Math.round(game.playT * 1000) })
        .then((r) => {
          listsRef.current = r.data;
          setLists(r.data);
          if (r.data.wallet) setWallet(r.data.wallet);
          setResult((cur) => (cur ? { ...cur, record: r.data.record && score > 0, saved: true } : cur));
        })
        // not saved (offline, or the server refused it): no "new best" for something not kept
        .catch(() => setResult((cur) => (cur ? { ...cur, record: false } : cur)));
    },
    [channelId],
  );

  /** The one button. */
  const press = useCallback(() => {
    batAudio.start();
    const game = gameRef.current;
    const ph = phaseRef.current;
    if (ph === "over") {
      if (performance.now() - overAtRef.current < 450) return; // don't skip the result by accident
      const next = new BatGame(undefined, listsRef.current?.mine?.best ?? 0);
      applyMarkers(next, listsRef.current);
      gameRef.current = next;
      setResult(null);
      setPhase("play");
      batAudio.setMuffled(false);
      next.flap();
      return;
    }
    if (ph === "paused") setPhase("play");
    if (ph === "menu") setPhase("play");
    game.flap();
  }, [applyMarkers, setPhase]);

  // keys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (shopRef.current) {
        if (e.code === "Escape") {
          setShop(false);
          setHelp(false);
        }
        return;
      }
      if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Enter") {
        e.preventDefault();
        if (e.repeat) return;
        press();
      } else if ((e.code === "KeyP" || e.code === "Escape") && phaseRef.current === "play" && gameRef.current.state === "play") {
        e.preventDefault();
        setPhase("paused");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, setPhase]);

  // pause when the window loses focus mid-flight
  useEffect(() => {
    const pause = () => {
      if (phaseRef.current === "play" && gameRef.current.state === "play") setPhase("paused");
    };
    const onVis = () => {
      if (document.hidden) pause();
    };
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [setPhase]);

  // renderer + loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const r = new BatRenderer(canvas);
    r.skin = skinRef.current;
    rendererRef.current = r;
    let dprCap = 2;
    const fit = () => {
      const rect = wrap.getBoundingClientRect();
      r.resize(rect.width, rect.height, Math.min(dprCap, window.devicePixelRatio || 1));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let fpsEma = 60;
    let slowFor = 0;
    let lastBiome = -1;
    const frame = (nowMs: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (nowMs - last) / 1000);
      last = nowMs;
      const game = gameRef.current;
      const running = phaseRef.current !== "paused";
      if (running) {
        acc += dt;
        while (acc >= STEP) {
          game.step();
          acc -= STEP;
        }
      }
      // what happened → sounds, effects
      for (const ev of game.events) {
        r.fx(ev, game, en);
        if (ev.type === "flap") batAudio.flap();
        else if (ev.type === "point") batAudio.point(ev.score);
        else if (ev.type === "firefly") {
          if (ev.gold) batAudio.gold();
          else batAudio.firefly();
        } else if (ev.type === "shield") batAudio.shieldUp();
        else if (ev.type === "shieldPop") batAudio.shieldPop();
        else if (ev.type === "hit") {
          batAudio.hit();
          batAudio.setMuffled(true);
        } else if (ev.type === "land") batAudio.land();
        else if (ev.type === "record") batAudio.record();
      }
      game.events.length = 0;
      const biome = game.state === "ready" ? 0 : biomeOf(game.score);
      if (biome !== lastBiome || game.state !== "dead") batAudio.setScene(biome, layerFor(game));
      lastBiome = biome;

      if (game.state === "dead" && phaseRef.current === "play" && game.deadT > 0.95) {
        overAtRef.current = performance.now();
        setPhase("over");
        submit(game);
      }

      r.draw(game, running ? acc / STEP : 1, running ? dt : 0, nowMs / 1000, en);

      // too slow? fewer pixels and no ambient effects
      fpsEma = fpsEma * 0.95 + (1 / Math.max(0.001, dt)) * 0.05;
      if (fpsEma < 45) slowFor += dt;
      else slowFor = 0;
      if (slowFor > 3 && !r.low) {
        r.low = true;
        dprCap = 1;
        fit();
      }
    };
    raf = requestAnimationFrame(frame);

    if (import.meta.env.DEV) {
      const w = window as unknown as Record<string, unknown>;
      w.__bat = () => {
        const g = gameRef.current;
        return { state: g.state, phase: phaseRef.current, score: g.score, y: g.y, vy: g.vy, fireflies: g.fireflies, gates: g.gates.map((x) => ({ x: x.x, c: g.gapCenter(x), gap: x.gap })), x: g.x };
      };
      w.__batPress = () => press();
      w.__batSkip = (n: number) => gameRef.current.debugSkip(n);
      w.__batGame = () => gameRef.current;
    }
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      batAudio.stop();
    };
  }, [en, press, setPhase, submit]);

  const top = lists?.top ?? [];
  const shopButton = (
    <div className="bat-wallet" onPointerDown={(e) => e.stopPropagation()}>
      {wallet && (
        <>
          <span className="bat-wallet-ff" title={tr("Светулки за харчене (събираш ги в полет)", "Fireflies to spend (you catch them in flight)")}>
            ✦ {wallet.fireflies}
          </span>
          <button className="bat-shop-btn" onClick={() => setShop(true)}>
            🎨 {tr("Скинове", "Skins")}
          </button>
        </>
      )}
      <button className="bat-help-btn" onClick={() => setHelp(true)} title={tr("Какво значи всичко", "What everything means")}>
        ❓ {tr("Как се играе", "How to play")}
      </button>
    </div>
  );
  const placeName = (b: number) => (en ? BIOME_NAMES_EN[b] : BIOME_NAMES[b]) ?? "";

  return (
    <div className="bat-view">
      <div
        className="bat-stage"
        ref={wrapRef}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          press();
        }}
      >
        <canvas ref={canvasRef} className="bat-canvas" />

        <div className="bat-tools" onPointerDown={(e) => e.stopPropagation()}>
          <button className={`bat-tool ${music ? "" : "off"}`} title={tr("Музика", "Music")} onClick={() => setMusic((v) => !v)}>
            {music ? "🎵" : "🔇"}
          </button>
          <input
            className="bat-vol"
            type="range"
            min={0}
            max={100}
            value={vol}
            onChange={(e) => setVol(Number(e.target.value))}
            title={tr("Сила на музиката", "Music volume")}
          />
          <button className={`bat-tool ${sfx ? "" : "off"}`} title={tr("Звукови ефекти", "Sound effects")} onClick={() => setSfx((v) => !v)}>
            {sfx ? "🔊" : "🔈"}
          </button>
          {phase === "play" && (
            <button className="bat-tool" title={tr("Пауза (P)", "Pause (P)")} onClick={() => setPhase("paused")}>
              ⏸
            </button>
          )}
        </div>

        {phase === "menu" && (
          <div className="bat-overlay">
            <div className="bat-card bat-menu">
              <div className="bat-title">{tr("Шмирколет", "Shmircolet")}</div>
              <div className="bat-sub">{tr("Петльо се е научил да лети (горе-долу) — пази го от комините, корените и ледовете.", "Petlyo the rooster has learnt to fly (sort of) — keep him clear of the chimneys, the roots and the ice.")}</div>
              <div className="bat-cta">{tr("Space / клик — размахай крила", "Space / click — flap")}</div>
              {shopButton}
              {best > 0 && (
                <div className="bat-mybest">
                  {tr("Твоят рекорд", "Your best")}: <b>{best}</b>
                </div>
              )}
              {top.length > 0 && <TopList rows={top.slice(0, 5)} meId={me?.id} en={en} />}
              <div className="bat-hint">{tr("Имената по препятствията са докъде са стигнали приятелите ти.", "The names on the gates show how far your friends got.")}</div>
            </div>
          </div>
        )}

        {phase === "paused" && (
          <div className="bat-overlay">
            <div className="bat-card bat-pause">
              <div className="bat-title small">{tr("Пауза", "Paused")}</div>
              <div className="bat-cta">{tr("Space / клик — продължи", "Space / click — go on")}</div>
            </div>
          </div>
        )}

        {phase === "over" && result && (
          <div className="bat-overlay">
            <div className={`bat-card bat-over ${result.record ? "record" : ""}`}>
              <div className="bat-title small">{result.record ? tr("Нов рекорд!", "New best!") : result.score === 0 ? tr("Опа!", "Oops!") : tr("Падна!", "Down you go!")}</div>
              <div className="bat-score">{result.score}</div>
              <div className="bat-stats">
                <span>✦ {result.fireflies} {tr("светулки", "fireflies")}</span>
                <span>🗺️ {placeName(result.biome)}</span>
                <span>🏆 {Math.max(best, result.score)}</span>
              </div>
              {result.fireflies > 0 && result.saved && (
                <div className="bat-earned">
                  +{result.fireflies} ✦ {tr("в торбичката", "to your pouch")}
                </div>
              )}
              {shopButton}
              {top.length > 0 && <TopList rows={top.slice(0, 5)} meId={me?.id} en={en} />}
              <div className="bat-cta">{tr("Space / клик — лети пак", "Space / click — fly again")}</div>
            </div>
          </div>
        )}
        {help && (phase === "menu" || phase === "over") && (
          <div className="bat-overlay bat-shop-wrap" onPointerDown={(e) => e.stopPropagation()}>
            <div className="bat-card bat-shop bat-help">
              <div className="bat-shop-head">
                <div className="bat-title small">❓ {tr("Как се играе", "How to play")}</div>
                <button className="bat-shop-x" onClick={() => setHelp(false)} title={tr("Затвори", "Close")}>
                  ✕
                </button>
              </div>
              <div className="bat-legend">
                <div className="bat-leg">
                  <span className="bat-leg-ico">⌨️</span>
                  <div>
                    <b>{tr("Махане", "Flap")}</b>
                    <small>{tr("Space, ↑, W, Enter, клик или докосване. P / Esc — пауза.", "Space, ↑, W, Enter, click or tap. P / Esc — pause.")}</small>
                  </div>
                </div>
                <div className="bat-leg">
                  <span className="bat-leg-ico ff">✦</span>
                  <div>
                    <b>{tr("Светулка", "Firefly")}</b>
                    <small>{tr("+1 в торбичката. С тях купуваш скинове.", "+1 to your pouch. They buy skins.")}</small>
                  </div>
                </div>
                <div className="bat-leg">
                  <span className="bat-leg-ico gold">✦</span>
                  <div>
                    <b>{tr("Златна светулка", "Golden firefly")}</b>
                    <small>
                      {tr(
                        `Рядка (около веднъж на 10 препятствия) и винаги до ръба на препятствието — рискът си струва: +${GOLD_VALUE} светулки и ${GOLD_SLOW_S} секунди забавен кадър ⏳.`,
                        `Rare (about once in 10 gates), always near the edge of a gate — worth the risk: +${GOLD_VALUE} fireflies and ${GOLD_SLOW_S} seconds of slow motion ⏳.`,
                      )}
                    </small>
                  </div>
                </div>
                <div className="bat-leg">
                  <span className="bat-leg-ico">🛡️</span>
                  <div>
                    <b>{tr("Щит", "Shield")}</b>
                    <small>
                      {tr(
                        `На всеки ${SHIELD_EVERY} светулки в един полет получаваш щит — мехур, който поема един удар (в препятствие или в земята). После за миг прелиташ през всичко. Щитовете не се трупат: само един наведнъж. Лентата горе вляво показва колко остават.`,
                        `Every ${SHIELD_EVERY} fireflies in one flight give you a shield — a bubble that takes one hit (a gate or the ground). Then for a moment you fly through anything. Shields don't stack: one at a time. The bar top left shows how many to go.`,
                      )}
                    </small>
                  </div>
                </div>
                <div className="bat-leg">
                  <span className="bat-leg-ico">🗺️</span>
                  <div>
                    <b>{tr("Места", "Places")}</b>
                    <small>{tr("Нощното село → Мъртвата гора (15) → Коледен Пирин (35) → Звездното небе (60), после се редуват. Всяко има своя музика.", "The night village → the dead forest (15) → Christmas in Pirin (35) → the starry sky (60), then they take turns. Each has its own music.")}</small>
                  </div>
                </div>
                <div className="bat-leg">
                  <span className="bat-leg-ico">🏷️</span>
                  <div>
                    <b>{tr("Имена по препятствията", "Names on the gates")}</b>
                    <small>{tr("Там са паднали приятелите ти в най-добрия си полет — прескочи ги!", "Where your friends' best flights ended — beat them!")}</small>
                  </div>
                </div>
                <div className="bat-leg">
                  <span className="bat-leg-ico">🎨</span>
                  <div>
                    <b>{tr("Скинове", "Skins")}</b>
                    <small>{tr("Петльо е основният. Прилепчето е безплатно, другите се купуват със светулки.", "Petlyo is the default. The bat is free, the others cost fireflies.")}</small>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
        {shop && wallet && (phase === "menu" || phase === "over") && (
          <div className="bat-overlay bat-shop-wrap" onPointerDown={(e) => e.stopPropagation()}>
            <div className="bat-card bat-shop">
              <div className="bat-shop-head">
                <div className="bat-title small">🎨 {tr("Скинове", "Skins")}</div>
                <span className="bat-wallet-ff">✦ {wallet.fireflies}</span>
                <button className="bat-shop-x" onClick={() => setShop(false)} title={tr("Затвори", "Close")}>
                  ✕
                </button>
              </div>
              <div className="bat-hint">{tr("Купуваш със светулките, които хващаш в полет.", "Paid with the fireflies you catch in flight.")}</div>
              <div className="bat-skins">
                {BAT_SKINS.map((s) => {
                  const owned = wallet.owned.includes(s.id);
                  const worn = wallet.skin === s.id;
                  const can = owned || wallet.fireflies >= s.price;
                  return (
                    <button
                      key={s.id}
                      className={`bat-skin ${worn ? "worn" : ""} ${owned ? "owned" : ""} ${s.kind}`}
                      disabled={worn || !can || buying !== null}
                      onClick={() => chooseSkin(s.id)}
                      title={s.desc}
                    >
                      <SkinPreview skin={s.id} />
                      <b>{en ? s.nameEn : s.name}</b>
                      <small>{s.desc}</small>
                      <span className="bat-skin-act">
                        {worn ? tr("✓ Носиш го", "✓ Wearing") : owned ? tr("Сложи", "Wear") : `✦ ${s.price}`}
                      </span>
                    </button>
                  );
                })}
              </div>
              {shopErr && <div className="bat-shop-err">{shopErr}</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** a little animated picture of a skin, flapping */
function SkinPreview({ skin }: { skin: BatSkinId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = 110 * dpr;
    cv.height = 84 * dpr;
    const c = cv.getContext("2d");
    if (!c) return;
    let raf = 0;
    const t0 = performance.now() + Math.random() * 400;
    const loop = (ms: number) => {
      raf = requestAnimationFrame(loop);
      const now = ms / 1000;
      const flapT = ((ms - t0) / 1000) % 0.7;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, 110, 84);
      drawFlyer(c, 55, 46 + Math.sin(now * 2.4) * 3, 0, flapT, now, false, 0, 1.15, skin);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [skin]);
  return <canvas ref={ref} className="bat-skin-pic" style={{ width: 110, height: 84 }} />;
}

function TopList({ rows, meId, en }: { rows: Row[]; meId?: string; en: boolean }) {
  return (
    <div className="bat-top">
      <div className="bat-top-title">{en ? "Top on the server" : "Класация на сървъра"}</div>
      {rows.map((r, i) => (
        <div key={r.userId} className={`bat-top-row ${r.userId === meId ? "me" : ""}`}>
          <span className="bat-top-pos">{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`}</span>
          <span className="bat-top-name">{r.username}</span>
          <span className="bat-top-ff">✦ {r.fireflies}</span>
          <span className="bat-top-best">{r.best}</span>
        </div>
      ))}
    </div>
  );
}
