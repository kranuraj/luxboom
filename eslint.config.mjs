// Code checks (npm run lint): Next.js and React rules, TypeScript, and accessibility (jsx-a11y).
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";

export default [
  { ignores: [".next/**", ".next-*/**", "node_modules/**", "public/**", "android/**", "scanner/**", ".claude/**", "next-env.d.ts", "test-results/**", "playwright-report/**"] },
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      ...Object.fromEntries(Object.entries(jsxA11y.configs.recommended.rules).map(([r, v]) => {
        const level = Array.isArray(v) ? v[0] : v;
        const off = level === "off" || level === 0;
        return [r, off ? "off" : Array.isArray(v) ? ["warn", ...v.slice(1)] : "warn"];
      })),
      // Tables switch to cards on phones, so their cells say role="cell" to keep table semantics.
      "jsx-a11y/no-interactive-element-to-noninteractive-role": ["warn", { tr: ["none", "presentation"], td: ["cell"], canvas: ["img"] }],
      // New in eslint-config-next 16 (React Compiler readiness): warnings for now, to work through later.
      ...Object.fromEntries(["refs", "set-state-in-effect", "immutability", "static-components", "purity", "preserve-manual-memoization"].map((r) => [`react-hooks/${r}`, "warn"])),
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
];
