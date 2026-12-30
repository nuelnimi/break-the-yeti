/** Draws public/logo.png (1:1) and the site icon from the same Yeti the arena uses. */
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { furPath } from "../src/lib/fur";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#dfe4ea"/><stop offset="1" stop-color="#8d96a3"/></linearGradient></defs>
<rect width="1024" height="1024" fill="#000"/>
<g transform="translate(512 604) scale(3.7)">
<path d="M-160 62 Q-120 30 -84 14" fill="none" stroke="#ff6a13" stroke-width="8" stroke-linecap="round"/>
<path d="${furPath()}" fill="url(#f)"/>
<path d="M-46 -34 C-50 -84 50 -84 46 -34 C44 2 -44 2 -46 -34Z" fill="#39414d"/>
<g fill="#fff"><circle cx="-17" cy="-44" r="10"/><circle cx="17" cy="-44" r="10"/></g>
<circle cx="-14" cy="-43" r="5"/><circle cx="20" cy="-43" r="5"/>
<path d="M-18 -20 Q0 -9 18 -20" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>
<path d="M-11 -17 l3.5 8 l4 -6.4z M11 -17 l-3.5 8 l-4 -6.4z" fill="#fff"/>
<path d="M-86 10 Q0 36 86 10 L84 24 Q0 50 -84 24Z" fill="#ff6a13"/>
</g></svg>`;
// sharp ships with Next.js.
const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp");
await sharp(Buffer.from(svg)).png().toFile("public/logo.png");
await sharp(Buffer.from(svg)).resize(256, 256).png().toFile("src/app/icon.png");
writeFileSync("public/logo.svg", svg);
console.log("wrote public/logo.png");
