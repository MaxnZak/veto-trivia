import js from "@eslint/js"
import tseslint from "typescript-eslint"

/*
 * Lint is part of `pnpm check`. Rules here encode the project's "one way to do
 * it" conventions (see AGENTS.md); each restriction says what to use instead.
 */
export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/dist/**", "docs/**"] },
  js.configs.recommended,
  { files: ["**/*.cjs"], languageOptions: { sourceType: "commonjs", globals: { module: "writable", require: "readonly" } } },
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
    files: ["packages/engine/src/**", "packages/domain/src/**"],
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
        { name: "fetch", message: "domain and engine never touch the network." },
        { name: "localStorage", message: "domain and engine never touch storage." },
        { name: "window", message: "domain and engine never touch the DOM." },
        { name: "document", message: "domain and engine never touch the DOM." },
      ],
    },
  },
)
