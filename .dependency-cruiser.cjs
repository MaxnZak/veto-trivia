/*
 * Package boundaries (TECH-SPEC §4). `pnpm deps` fails on any violation.
 * Each rule names the package that may not depend on another, and why.
 */
const pkg = (name) => `^(packages|apps)/${name}/`

/** Which internal packages each package may import. Anything not listed is forbidden. */
const allowed = {
  domain: [],
  engine: ["domain"],
  judge: ["domain"],
  cpd: ["domain"],
  api: ["domain"],
  content: ["domain"],
  server: ["domain", "api", "cpd", "judge"],
  web: ["domain", "api", "engine", "judge", "cpd"],
}
const all = Object.keys(allowed)

module.exports = {
  forbidden: [
    { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
    {
      name: "not-to-unresolvable",
      comment: "An import that does not resolve is usually a package used without being declared in package.json.",
      severity: "error",
      from: {},
      // Vite plugins' virtual modules (virtual:pwa-register/react) only exist at build time.
      to: { couldNotResolve: true, pathNot: "^virtual:" },
    },
    {
      name: "no-undeclared-dependency",
      comment: "Declare every package you import in that package's own package.json.",
      severity: "error",
      from: {},
      to: { dependencyTypes: ["npm-no-pkg", "npm-unknown"] },
    },
    ...all.map((from) => ({
      name: `${from}-boundaries`,
      comment: `${from} may only import ${allowed[from].join(", ") || "no other internal package"} (TECH-SPEC §4).`,
      severity: "error",
      from: { path: pkg(from) },
      to: {
        path: `^(packages|apps)/(${all.filter((to) => to !== from && !allowed[from].includes(to)).join("|")})/`,
      },
    })),
    {
      name: "supabase-only-for-sign-in",
      comment: "Only apps/web/src/lib/supabase.ts may import supabase-js: Supabase is for signing in (TECH-SPEC §5.4).",
      severity: "error",
      from: { pathNot: "^apps/web/src/lib/supabase\\.ts$" },
      to: { path: "@supabase/supabase-js" },
    },
    {
      name: "pure-packages-no-node",
      comment: "domain, engine, judge and cpd run in the browser: no Node built-ins.",
      severity: "error",
      from: { path: "^packages/(domain|engine|judge|cpd)/src/" },
      to: { dependencyTypes: ["core"] },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    // Our own tests and build output only: npm packages also live in dist/ folders and must stay visible.
    exclude: { path: "^(apps|packages)/[^/]+/(test|dist)/" },
    tsPreCompilationDeps: true,
    // apps/web declares the "@/" alias; it extends the base config, so it resolves every package.
    tsConfig: { fileName: "apps/web/tsconfig.json" },
    combinedDependencies: true,
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "default"] },
  },
}
