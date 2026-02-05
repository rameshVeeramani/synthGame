import * as esbuild from "esbuild";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const watch = process.argv.includes("--watch");

const root = process.cwd();
const outdir = path.join(root, "public", "assets");
await mkdir(outdir, { recursive: true });

const ctx = await esbuild.context({
  entryPoints: [path.join(root, "client", "src", "main.ts")],
  bundle: true,
  sourcemap: true,
  minify: !watch,
  format: "iife",
  target: ["es2020"],
  outfile: path.join(outdir, "game.js"),
  define: {
    "process.env.NODE_ENV": JSON.stringify(watch ? "development" : "production")
  }
});

if (watch) {
  await ctx.rebuild();
  await ctx.watch();
  // eslint-disable-next-line no-console
  console.log("[client] watching...");
} else {
  await ctx.rebuild();
  await ctx.dispose();
  // eslint-disable-next-line no-console
  console.log("[client] built public/assets/game.js");
}
