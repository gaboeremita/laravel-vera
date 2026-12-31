import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default defineConfig([
	{
		ignores: [
			"**/vendor/**",
			"**/public/build/**",
			"**/public/basis/**",
			".claude/**",
			".codex/**",
			"resources/js/ziggy.js",
			"storage/**",
		],
	},
	js.configs.recommended,
	{
		files: ["resources/js/**/*.{ts,tsx}"],
		languageOptions: {
			ecmaVersion: "latest",
			sourceType: "module",
			parserOptions: {
				ecmaFeatures: { jsx: true },
			},
			globals: globals.browser,
		},
		plugins: {
			"react-hooks": reactHooks,
			"react-refresh": reactRefresh,
		},
		rules: {
			...reactHooks.configs.recommended.rules,
			"react-refresh/only-export-components": "warn",
			"no-unused-vars": ["warn", { ignoreRestSiblings: true }],
		},
	},
	{
		files: ["resources/js/**/*.{ts,tsx,mts}", "tests/**/*.ts"],
		extends: [tseslint.configs.recommendedTypeChecked],
		languageOptions: {
			parserOptions: { projectService: true },
		},
		rules: {
			"@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }],
			"@typescript-eslint/consistent-type-definitions": ["error", "interface"],
			"@typescript-eslint/no-non-null-assertion": "error",
			"@typescript-eslint/switch-exhaustiveness-check": "error",
		},
	},
	{
		files: ["resources/js/**/*.ts"],
		rules: {
			"@typescript-eslint/explicit-module-boundary-types": "error",
		},
	},
	{
		files: ["resources/js/**/*.{ts,tsx}"],
		ignores: ["resources/js/store/hooks.ts", "resources/js/store/serverApi.ts"],
		rules: {
			"no-restricted-imports": ["error", {
				paths: [
					{ name: "react-redux", importNames: ["useDispatch", "useSelector", "useStore"], message: "Use the typed hooks in store/hooks.ts." },
					...["@reduxjs/toolkit/query", "@reduxjs/toolkit/query/react"].map((name) => ({ name, importNames: ["createApi", "fetchBaseQuery"], message: "Add endpoints to serverApi with injectEndpoints." })),
				],
			}],
		},
	},
	{
		files: ["tests/**/*.ts"],
		rules: {
			"@typescript-eslint/no-floating-promises": ["error", { allowForKnownSafeCalls: [{ from: "package", name: "test", package: "node:test" }] }],
		},
	},
	{
		files: ["{resources/js,tests}/**/*.{js,jsx,mjs}"],
		languageOptions: {
			parserOptions: { ecmaFeatures: { jsx: true } },
		},
		rules: {
			"no-restricted-syntax": ["error", { selector: "Program", message: "Write this file in TypeScript." }],
		},
	},
]);
