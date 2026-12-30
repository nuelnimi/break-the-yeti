"use client";
import { MotionConfig } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { SHOTS, world, type Shot } from "@/world/store";
import { Attempts } from "./attempts";
import { Nav, Opening } from "./chrome";
import { Compare } from "./compare";
import { Counter } from "./counter";
import { Finale } from "./finale";
import { Ghost, type GhostHandle } from "./ghost";
import { Hero, useMood } from "./hero";
import { Limits } from "./limits";
import { calm, Cord, glide, ScrollTrigger, useSmoothScroll } from "./motion";
import { BEATS, Story } from "./story";
import { Use } from "./use";
import { Why } from "./why";
import { findGhost, useArenaState, useAttack } from "./use-arena";

const World = dynamic(() => import("@/world/world"), { ssr: false });

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (t: number) => t * t * (3 - 2 * t);
const span = (t: number, a: number, b: number) => ease(clamp((t - a) / (b - a)));
const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000));

/**
 * Works out the whole 3D scene from where the page is scrolled. A pure function of
 * position, so jumping anywhere always lands on the right picture.
 */
function direct(stage: HTMLElement) {
  const vh = innerHeight, tall = innerWidth / vh < 0.9;
  const top = (id: string) => document.getElementById(id)!.getBoundingClientRect();
  const what = top("what"), how = top("how"), twins = top("compare"), limits = top("limits"), end = top("finale");
  const outOfHero = clamp((vh * 0.92 - what.top) / (vh * 0.6));
  const intoStory = ease(clamp((vh * 0.6 - how.top) / (vh * 0.55)));
  const story = clamp(-how.top / (how.height - vh));
  const intoTwins = clamp((vh * 0.9 - twins.top) / (vh * 0.8));
  const outOfTwins = clamp((vh - limits.top) / (vh * 0.7));
  const intoEnd = clamp((vh - end.top) / vh);
  const hero = top("attack");
  const inHero = hero.bottom > 0 && intoStory === 0;

  let shot: Shot, seen: number;
  if (intoEnd > 0) { shot = SHOTS.finale; seen = 1; }
  else if (intoTwins >= 0.5) { shot = tall ? SHOTS.twinsTall : SHOTS.twins; seen = ease(Math.min(clamp(intoTwins * 2 - 1), 1 - outOfTwins)); }
  else {
    const to = tall ? { ...SHOTS.story, x: 0.5, tx: 0.5, ty: 2.5, y: 2.1 } : SHOTS.story;
    shot = Object.fromEntries(Object.entries(tall ? SHOTS.heroTall : SHOTS.hero).map(([k, v]) => [k, v + (to[k as keyof Shot] - v) * intoStory])) as Shot;
    seen = Math.min(inHero ? 1 : intoStory, 1 - ease(clamp(intoTwins * 2)));
  }
  Object.assign(world.cam, shot);

  if (intoStory > 0.05) {
    world.coins = span(story, 0.02, 0.17) * (1 - span(story, 0.8, 0.95));
    world.receipt = span(story, 0.12, 0.24) * (1 - span(story, 0.86, 0.97));
  } else if (world.receipt) { world.receipt = 0; world.coins = 0; }

  stage.style.opacity = String(seen);
  // In the two snow scenes the Yeti belongs to the landscape, so it scrolls with it.
  stage.style.transform = `translateY(${intoEnd > 0 ? Math.max(0, end.top) : inHero ? Math.min(0, hero.top) : 0}px)`;
  const labels = (css: string, o: number) => document.querySelectorAll<HTMLElement>(css).forEach((el) => { el.style.opacity = String(o); el.style.visibility = o < 0.01 ? "hidden" : "visible"; });
  labels("#vault-label", intoEnd > 0 ? 0 : 1 - clamp(outOfHero * 5));
  labels(".twin-label", intoEnd <= 0 && intoTwins >= 0.5 ? seen : 0);
  return { beat: Math.min(BEATS.length - 1, Math.floor(story * BEATS.length * 0.999)), playing: seen > 0.005 };
}

export function Home() {
  const { state, failed, refresh } = useArenaState();
  const { run, start, clear, replay } = useAttack(refresh);
  const stage = useRef<HTMLDivElement>(null), ghost = useRef<GhostHandle>(null);
  const [beat, setBeat] = useState(0), [playing, setPlaying] = useState(true), [ready, setReady] = useState(false), [still, setStill] = useState(false);
  const live = useRef(run);
  live.current = run;
  const lone = run && run.lane !== "twin" && !run.theft ? run : null;
  useMood(lone);

  const onScroll = useCallback(() => {
    if (!stage.current) return;
    const now = direct(stage.current);
    setBeat(now.beat);
    setPlaying(now.playing);
  }, []);
  useSmoothScroll(onScroll);
  useEffect(() => { setStill(calm()); }, []);
  useEffect(() => { ScrollTrigger.refresh(); }, [state?.feed.length, ready]);
  useEffect(() => {
    const move = (e: PointerEvent) => { world.pointer.x = (e.clientX / innerWidth) * 2 - 1; world.pointer.y = 1 - (e.clientY / innerHeight) * 2; };
    addEventListener("pointermove", move, { passive: true });
    return () => removeEventListener("pointermove", move);
  }, []);

  // === The ghost. Any real click, key or scroll takes the page back from it. ===
  const turn = useRef(0);
  const [touring, setTouring] = useState(false);
  const stop = useCallback(() => {
    turn.current++;
    setTouring(false);
    ghost.current?.hide();
  }, []);
  useEffect(() => {
    const mine = (e: Event) => { if (e.isTrusted && !(e.target as Element | null)?.closest?.("[data-tour]")) stop(); };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach((n) => addEventListener(n, mine, { passive: true }));
    return () => events.forEach((n) => removeEventListener(n, mine));
  }, [stop]);

  const click = (name: string) => document.querySelector<HTMLElement>(`[data-ghost="${name}"]`)?.click();
  const decided = async () => { for (let i = 0; i < 100 && !live.current?.decided; i++) await wait(0.25); };

  /** The page demonstrates itself: real clicks, real transactions. */
  const tour = async () => {
    const me = ++turn.current, g = ghost.current!;
    setTouring(true);
    // Quiet spots, so its words never cover what they are about.
    const tall = innerWidth / innerHeight < 0.9;
    const aside: [number, number] = tall ? [0.1, 0.36] : [0.68, 0.44], corner: [number, number] = tall ? [0.12, 0.8] : [0.09, 0.2], between: [number, number] = tall ? [0.24, 0.3] : [0.43, 0.42];
    const act: (() => unknown)[] = [
      () => glide(0, 0.8), clear, () => g.show(),
      () => g.say("Watch me rob this AI. For real."), () => wait(2.2),
      // With the AI online the hero starts as a chat, so take the key first.
      async () => {
        if (!document.querySelector('[data-ghost="steal"]')) return;
        g.say("I don’t even need to talk to it.");
        await g.to('[data-ghost="steal"]');
        await wait(1.2);
        if (turn.current !== me) return;
        await g.press();
        click("steal");
        await wait(0.6);
      },
      () => g.to('[data-ghost="ignore"]'), () => g.say("This signs the theft with its own key."), () => wait(1.8),
      () => g.press(), () => click("ignore"), () => g.say(""), () => g.to(aside), decided,
      () => g.say("Sui said no. The money never moved."), () => wait(3.2),
      () => g.say("Here’s why."), () => Promise.all([glide("#how", 1.6), g.to(corner, 1.6)]), () => wait(1),
      () => { g.say("The money comes with a receipt."); }, () => wait(1.8),
      () => { const s = document.getElementById("how")!; return glide(s.offsetTop + s.offsetHeight - innerHeight, 9); },
      () => g.say("Break the deal and it all rewinds."), () => wait(2.2),
      () => g.say("Now without a leash."), () => glide("#compare", 1.8), () => g.to('[data-ghost="both"]'), () => wait(0.5),
      () => g.press(), () => click("both"), () => g.say("Same key, two vaults."), () => g.to(between), decided,
      () => g.say("One lost $100. One lost nothing."), () => wait(4.2),
      () => glide("#limits", 1.6), () => g.say("Find the limit yourself."), () => g.to('[data-ghost="sign"]'), () => wait(2.4),
      () => glide("#attempts", 1.6), () => g.to('[data-ghost="check"]'), () => g.say("Every attempt is public. Check any of them."), () => wait(3),
      () => glide(0, 2.2), clear, () => g.say("Your turn."), () => wait(1.8),
    ];
    for (const step of act) {
      if (turn.current !== me) return;
      await step();
    }
    if (turn.current === me) stop();
  };

  // Left alone, the hero shows a real earlier attempt once.
  const feed = state?.feed;
  const waiting = ready && Boolean(feed?.length);
  const feedNow = useRef(feed);
  feedNow.current = feed;
  useEffect(() => {
    if (!waiting || calm() || sessionStorage.getItem("ghosted")) return;
    const me = turn.current;
    const mineStill = () => turn.current === me && !live.current && scrollY < 80;
    const timer = setTimeout(async () => {
      if (!mineStill()) return;
      const found = await findGhost(feedNow.current ?? []);
      const g = ghost.current;
      if (!found || !g || !mineStill()) return;
      sessionStorage.setItem("ghosted", "1");
      await g.show();
      if (turn.current !== me) return;
      const chatting = document.querySelector('[data-ghost="steal"]');
      g.say(chatting ? `A visitor stole its key. Attempt ${found.item.number}.` : `A visitor tried this. Attempt ${found.item.number}.`);
      await g.to(`[data-ghost="${chatting ? "steal" : found.attack}"]`, 1.5);
      await wait(1.1);
      if (!mineStill()) return void g.hide();
      await g.press();
      g.say("");
      await replay(found);
      await wait(4.5);
      if (turn.current !== me) return;
      g.hide();
      if (live.current?.replay) clear();
    }, 5200);
    return () => clearTimeout(timer);
  }, [waiting, replay, clear]);

  const balance = (lone?.verdict?.outcome === "settled" ? lone.verdict.after?.usd : undefined) ?? state?.vault.usd ?? null;
  return (
    <MotionConfig reducedMotion="user">
      <Opening ready={ready} />
      <div data-tour><Nav tour={touring ? stop : tour} touring={touring} /></div>
      <div ref={stage} className="pointer-events-none fixed inset-0 z-10"><World playing={playing} still={still} onReady={() => setReady(true)} /></div>
      <div id="vault-label" className="pointer-events-none fixed left-0 top-0 z-20 rounded-2xl max-md:z-[5] bg-white/80 px-4 py-2 text-center shadow-[0_6px_24px_rgb(40_80_130/0.14)]">
        <p className="num text-[clamp(1.125rem,1.5vw,1.5rem)] font-medium leading-none"><Counter dollars value={balance} /></p>
        <p className="mt-1 text-sm text-ink/70">test money</p>
      </div>
      <main>
        <Hero state={state} failed={failed} run={run} start={start} clear={clear} ready={ready} />
        <Why state={state} />
        <Story beat={beat} />
        <Compare state={state} run={run} start={() => start({ lane: "twin" })} />
        <Cord className="relative z-20" d="M-20 30 C 260 30 330 250 520 240 C 700 230 640 60 520 90 C 400 120 560 290 1020 230" />
        <Limits state={state} run={run} start={start} />
        <Cord className="relative z-20" d="M1020 40 C 700 40 700 260 430 250 C 220 240 300 90 -20 120" />
        <Attempts state={state} />
        <Cord className="relative z-20" d="M-20 40 C 300 40 380 230 560 200 C 720 170 640 40 540 80 C 440 120 640 280 1020 150" />
        <Use />
        <Finale />
      </main>
      <Ghost ref={ghost} />
    </MotionConfig>
  );
}
