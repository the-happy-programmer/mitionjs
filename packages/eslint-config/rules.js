/**
 * Rules that enforce the project rules in /CLAUDE.md. They are appended last
 * by every config, so presets loaded earlier can't switch them off.
 */

/** @type {import("eslint").Linter.Config} */
export const projectRules = {
  rules: {
    // Clean code: strict TypeScript.
    "@typescript-eslint/no-explicit-any": "error",
    "@typescript-eslint/no-non-null-assertion": "error",
    "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
    // No dead code.
    "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    "no-unreachable": "error",
    // Security: no dynamic code or raw HTML sinks.
    "no-eval": "error",
    "no-implied-eval": "error",
    "no-new-func": "error",
    "no-script-url": "error",
    "no-restricted-properties": [
      "error",
      {
        property: "innerHTML",
        message: "Raw HTML sinks are banned. Render text, or see the HTML rules in CLAUDE.md.",
      },
      { property: "outerHTML", message: "Raw HTML sinks are banned." },
      { property: "insertAdjacentHTML", message: "Raw HTML sinks are banned." },
      { object: "document", property: "write", message: "document.write is banned." },
    ],
    "no-restricted-syntax": [
      "error",
      {
        selector: "MemberExpression[property.name='__proto__']",
        message: "Don't touch __proto__. Use Object.create(null) or Object.getPrototypeOf.",
      },
    ],
  },
};

/** React-specific additions to {@link projectRules}. */
/** @type {import("eslint").Linter.Config} */
export const reactRules = {
  rules: {
    // Allowed only with a disable comment that says where the escaped HTML comes from.
    "react/no-danger": "error",
    "react/jsx-no-target-blank": "error",
    "react/jsx-no-script-url": "error",
  },
};
