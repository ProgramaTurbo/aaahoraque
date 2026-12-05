/** Test-only TypeScript loader: uses the installed build tools, writes no files. */
import { createRequire, Module } from "node:module";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
const web = fileURLToPath(new URL("../../apps/web/", import.meta.url));
export async function loadProjectModule(relativePath) {
  const { build } = createRequire(realpathSync(web + "node_modules/drizzle-kit/bin.cjs"))("esbuild");
  const bundled = await build({
    entryPoints: [web + relativePath], bundle: true, write: false, platform: "node", format: "cjs", packages: "external", tsconfig: web + "tsconfig.json",
    plugins: [{ name: "server-only-test-marker", setup(api) {
      api.onResolve({ filter: /^server-only$/ }, () => ({ path: "marker", namespace: "test-marker" }));
      api.onLoad({ filter: /.*/, namespace: "test-marker" }, () => ({ contents: "", loader: "js" }));
    } }],
  });
  const compiled = new Module(web + "test-module.cjs");
  compiled.filename = web + "test-module.cjs";
  compiled.paths = Module._nodeModulePaths(web);
  compiled._compile(bundled.outputFiles[0].text, compiled.filename);
  return compiled.exports;
}
