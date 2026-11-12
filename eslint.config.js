import js from "@eslint/js"
import reactHooks from "eslint-plugin-react-hooks"
import tseslint from "typescript-eslint"

/*
 * Lint is part of `pnpm check`. Rules here encode the project's "one way to do
 * it" conventions (see AGENTS.md); each restriction says what to use instead.
 */
export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/dist/**", "docs/**", "**/routeTree.gen.ts", "supabase/**"] },
  js.configs.recommended,
  { files: ["**/*.cjs"], languageOptions: { sourceType: "commonjs", globals: { module: "writable", require: "readonly" } } },
  // Operator scripts (scripts/*.mjs, deploy/*.mjs) run on Node: its globals are there.
  { files: ["scripts/**/*.mjs", "deploy/**/*.mjs"], languageOptions: { globals: { console: "readonly", process: "readonly", fetch: "readonly", Buffer: "readonly" } } },
  ...tseslint.configs.strict,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "no-restricted-syntax": [
        "error",
        { selector: "TSEnumDeclaration", message: "Use Schema.Literals (or a const array of literals) instead of an enum." },
      ],
    },
  },
  {
    // The rules of the game must stay pure and deterministic.
    files: ["packages/{domain,engine,judge,cpd}/src/**"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Use the injected Random (Context.random) so games are reproducible." },
        { object: "Date", property: "now", message: "Take the time from Context.now so games are reproducible." },
      ],
      "no-restricted-syntax": [
        "error",
        { selector: "TSEnumDeclaration", message: "Use Schema.Literals (or a const array of literals) instead of an enum." },
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: "Take the time from Context.now so games are reproducible." },
      ],
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: "Pure packages never touch the network." },
        { name: "localStorage", message: "Pure packages never touch storage." },
        { name: "window", message: "Pure packages never touch the DOM." },
        { name: "document", message: "Pure packages never touch the DOM." },
      ],
    },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "no-restricted-syntax": [
        "error",
        { selector: "TSEnumDeclaration", message: "Use Schema.Literals (or a const array of literals) instead of an enum." },
        {
          selector: "MemberExpression[object.name='supabase'][property.name=/^(from|rpc|channel|storage|realtime|functions)$/]",
          message: "Supabase is for signing in only: read and write data through the API (TECH-SPEC §5.4).",
        },
      ],
    },
  },
  {
    // Effect stays inside the API client; components use React and TanStack Query (TECH-SPEC §6.2).
    files: ["apps/web/src/**/*.{ts,tsx}"],
    ignores: ["apps/web/src/api/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ group: ["effect", "effect/*"], message: "Effect is only used inside src/api. Call the hooks in src/api/queries.ts." }] }],
    },
  },
)
