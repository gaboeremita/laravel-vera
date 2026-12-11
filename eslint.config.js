import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";

export default [
	{
		ignores: [
			"**/vendor/**",
			"**/public/build/**",
			"**/public/basis/**",
			".claude/**",
			"resources/js/ziggy.js",
			"storage/**",
		],
	},
	js.configs.recommended,
	{
		files: ["resources/js/**/*.{js,jsx}"],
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
		files: ["tests/Unit/**/*.js"],
		languageOptions: {
			ecmaVersion: "latest",
			sourceType: "module",
			globals: globals.node,
		},
	},
];