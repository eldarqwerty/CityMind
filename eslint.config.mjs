import next from "eslint-config-next/core-web-vitals";
import tseslint from "typescript-eslint";

const config = [
  { ignores: [".next/**", "dist/**", "classic/**", "backend/**", "screenshots/**", ".agents/**", ".claude/**", "*.mjs", "e2e/**", "tests/*.js", "next-env.d.ts"] },
  ...next,
  ...tseslint.configs.recommended.map((c) => ({ ...c, files: ["**/*.ts", "**/*.tsx"] })),
  { files: ["**/*.ts", "**/*.tsx"], rules: { "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }] } },
  // Three.js objects are changed in place on every frame, outside of React state
  { files: ["components/scene/**"], rules: { "react-hooks/immutability": "off" } },
];
export default config;
