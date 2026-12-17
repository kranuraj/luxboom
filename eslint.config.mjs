// Code checks (npm run lint): Next.js and React rules, TypeScript, and accessibility (jsx-a11y).
import { FlatCompat } from "@eslint/eslintrc";
import jsxA11y from "eslint-plugin-jsx-a11y";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

export default [
  { ignores: [".next/**", ".next-*/**", "node_modules/**", "public/**", "android/**", "scanner/**", ".claude/**", "next-env.d.ts", "test-results/**", "playwright-report/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      ...Object.fromEntries(Object.entries(jsxA11y.configs.recommended.rules).map(([r, v]) => [r, (Array.isArray(v) ? v[0] : v) === "off" ? "off" : "warn"])),
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
];
