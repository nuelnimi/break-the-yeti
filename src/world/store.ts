/**
 * Everything the 3D world reads each frame. The page writes to it directly (GSAP
 * tweens, scroll position, attack results) so nothing here re-renders React.
 */
export type Mood = "idle" | "thinking" | "lunge" | "held" | "refused" | "traded";

export type Shot = { x: number; y: number; z: number; tx: number; ty: number; tz: number };
export const SHOTS = {
  hero: { x: 0, y: 2.55, z: 10.5, tx: 0, ty: 2.24, tz: 0 },
  heroTall: { x: 0, y: 2.3, z: 8.6, tx: 0, ty: 1.58, tz: 0 },
  story: { x: -1.5, y: 1.9, z: 9.2, tx: -1.1, ty: 1.5, tz: 0 },
  twins: { x: 24, y: 1.9, z: 12.4, tx: 24, ty: 1.35, tz: 0 },
  twinsTall: { x: 24, y: 1.9, z: 17, tx: 24, ty: 1.2, tz: 0 },
  finale: { x: 0, y: 2.7, z: 9.8, tx: 0, ty: 3.75, tz: 0 },
} satisfies Record<string, Shot>;

export const world = {
  mood: "idle" as Mood,
  /** Pointer in -1..1, or where the ghost cursor is. */
  pointer: { x: 0, y: 0 },
  /** Where the camera is and what it looks at. */
  cam: { ...SHOTS.hero } as Shot,
  /** Coins on their way from the vault to the Yeti: 0 in the vault, 1 delivered. */
  coins: 0,
  /** The receipt: 0 hidden, 1 in hand. */
  receipt: 0,
  /** The unprotected twin vault: 0 whole, 1 broken open. */
  shatter: 0,
  /** A kick to the protected twin vault. Decays by itself. */
  jolt: 0,
  /** Rises as the leash pulls tight. Written by the Yeti. */
  tension: 0,
};
