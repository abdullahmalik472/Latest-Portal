// postinstall: fixes next/font preloading on Windows (Next.js 14).
//
// Next's NextFontManifestPlugin finds the font modules with
//   mod.request.includes("/next-font-loader/index.js?")
// On Windows webpack's module requests use backslashes, so that never matches: the font manifest stays empty
// and pages get NO <link rel="preload" as="font">. The font still loads (self-hosted, with a size-adjusted
// fallback), just later. Linux builds (our Docker images) were never affected.
//
// This script normalises the slashes before the check. It is idempotent, only touches Next 14, and does
// nothing (with a message) if the code it expects is not there, e.g. after upgrading Next.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const BROKEN = '_mod_request.includes("/next-font-loader/index.js?")';
const FIXED = '_mod_request.replace(/\\\\/g, "/").includes("/next-font-loader/index.js?")';

try {
  const { version } = require("next/package.json");
  const file = require.resolve("next/dist/build/webpack/plugins/next-font-manifest-plugin.js");
  const src = readFileSync(file, "utf8");
  if (src.includes(FIXED)) {
    console.log("patch-next-font: already applied");
  } else if (!version.startsWith("14.") || !src.includes(BROKEN)) {
    console.log(`patch-next-font: next ${version} does not have the expected code, nothing changed`);
  } else {
    writeFileSync(file, src.replace(BROKEN, FIXED));
    console.log(`patch-next-font: fixed font preloading on Windows (next ${version})`);
  }
} catch (err) {
  // Never fail an install over an optimisation.
  console.log(`patch-next-font: skipped (${err.message})`);
}
