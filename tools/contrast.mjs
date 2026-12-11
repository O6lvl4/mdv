// Every text color of every theme reads at 4.5:1 or better on the page and on code.
//   node tools/contrast.mjs
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../assets/themes.css", import.meta.url), "utf8");
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

let failed = false;
for (const [, name, body] of css.matchAll(/\[data-theme="(\w+)"\] \{([^}]*)\}/g)) {
  const colors = Object.fromEntries([...body.matchAll(/--(\w+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
  const texts = Object.keys(colors).filter((k) => !["bg", "line", "faint"].includes(k));
  const pairs = texts.flatMap((k) => ["bg", "faint"].map((on) => ({ pair: `${k} on ${on}`, ratio: contrast(colors[k], colors[on]) })));
  const low = pairs.filter((p) => p.ratio < 4.5);
  const worst = pairs.reduce((a, b) => (a.ratio < b.ratio ? a : b));
  console.log(`${name.padEnd(9)} ${texts.length} colors, lowest ${worst.ratio.toFixed(2)} (${worst.pair})`);
  for (const p of low) console.log(`  FAILED: ${p.pair} ${p.ratio.toFixed(2)}`);
  failed ||= low.length > 0 || texts.length !== 14;
}
if (failed) process.exit(1);
