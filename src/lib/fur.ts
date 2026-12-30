/** Shaggy outline: a tall mound with downward tufts, built on one side and mirrored. */
export function furPath() {
  const r = (n: number) => Math.round(n * 10) / 10;
  const at = (t: number) => ({ x: Math.sin(t * Math.PI / 2) ** 0.8 * 92, y: 104 - Math.cos(t * Math.PI / 2) ** 0.62 * 208 });
  const n = 15;
  const right: { c: [number, number]; tip: [number, number]; end: [number, number] }[] = [];
  for (let i = 1; i <= n; i++) {
    const end = at(i / n), mid = at((i - 0.35) / n);
    const steep = Math.min(1, mid.x / 80);
    const len = 4 + 9 * steep + ((i * 7) % 3) * 2.5;
    right.push({
      c: [r(mid.x + len * 0.55), r(mid.y - len * 0.1)],
      tip: [r(end.x + len * 0.75 * steep), r(end.y + len * 0.45)],
      end: [r(end.x - 2), r(end.y)],
    });
  }
  const top = at(0);
  let d = `M0 ${r(top.y)}`;
  for (const { c, tip, end } of right) d += ` Q${c} ${tip} L${end}`;
  for (let x = 84, i = 0; x > -84; x -= 12, i++) d += ` L${x - 5} ${113 + (i % 3) * 3} L${x - 12} 104`;
  for (let i = right.length - 1; i >= 0; i--) {
    const { c, tip } = right[i];
    const start = i ? right[i - 1].end : [0, r(top.y)];
    d += ` L${-tip[0]} ${tip[1]} Q${-c[0]} ${c[1]} ${-start[0]} ${start[1]}`;
  }
  return d + "Z";
}
