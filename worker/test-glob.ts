/**
 * Tests only. import.meta.glob is Vite-only, so give the premade templates an empty map (they render instead).
 * Import this first, then load anything that reaches estates/templates.ts with `await import(…)`.
 */
Bun.plugin({
  name: "no-vite-glob",
  setup(build) {
    build.onLoad({ filter: /worker\/estates\/templates\.ts$/ }, async ({ path }) => {
      // Transpiled here because older Bun parses a plugin's "ts" contents as JavaScript.
      const js = new Bun.Transpiler({ loader: "ts" }).transformSync(await Bun.file(path).text());
      return { contents: js.replace("import.meta.glob(", "((..._) => ({}))("), loader: "js" };
    });
  },
});
