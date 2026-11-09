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
      to: { couldNotResolve: true },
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
      name: "pure-packages-no-node",
      comment: "domain, engine, judge and cpd run in the browser: no Node built-ins.",
      severity: "error",
      from: { path: "^packages/(domain|engine|judge|cpd)/src/" },
      to: { dependencyTypes: ["core"] },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(test|dist)/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    combinedDependencies: true,
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "default"] },
  },
}
