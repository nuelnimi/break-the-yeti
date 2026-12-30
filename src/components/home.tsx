"use client";
import { MotionConfig } from "motion/react";
import { Arena } from "./arena";
import { Attempts } from "./attempts";
import { Build } from "./build";
import { Nav, Opening } from "./chrome";
import { Compare } from "./compare";
import { How } from "./how";
import { useArenaState, useAttack } from "./use-arena";

export function Home() {
  const { state, failed, refresh } = useArenaState();
  const { run, start, clear } = useAttack(refresh);
  return (
    <MotionConfig reducedMotion="user">
      <Opening />
      <Nav />
      <main>
        <Arena state={state} failed={failed} run={run} start={start} clear={clear} />
        <Compare state={state} run={run} start={() => start({ lane: "twin" })} />
        <How />
        <Attempts state={state} />
        <Build />
      </main>
    </MotionConfig>
  );
}
