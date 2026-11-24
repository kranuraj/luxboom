import { defineConfig } from "@playwright/test";

// Unit tests (no browser, no server): the chart indicators against the scanner's reference outputs.
export default defineConfig({
  testDir: "tests/unit",
  reporter: [["list"]],
  fullyParallel: true,
});
