import { plugin } from "bun";

/*
 * The shared packages/core code marks server modules with `import "server-only"`, which
 * throws outside a React Server Components build. This whole process is a
 * server, so load that package as an empty module. Loaded with --preload.
 */
plugin({
  name: "server-only",
  setup(build) {
    build.onLoad({ filter: /[\\/]node_modules[\\/]server-only[\\/]index\.js$/ }, () => ({ contents: "export {};", loader: "js" }));
  },
});
