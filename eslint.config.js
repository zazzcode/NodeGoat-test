"use strict";

const globals = require("globals");

const mustBeStrict = ["error", {
    selector: "Program:has(:function):not(:has(ExpressionStatement[directive='use strict']))",
    message: "Missing \"use strict\"."
}];

module.exports = [
    { ignores: ["app/assets/vendor/**", ".agents/**", ".zazzles/**"] },
    {
        files: ["**/*.js"],
        languageOptions: {
            ecmaVersion: 2020,
            sourceType: "commonjs",
            globals: { ...globals.node }
        },
        rules: {
            "camelcase": ["error", { properties: "always" }],
            "eqeqeq": "error",
            "max-len": ["error", { code: 120 }],
            "new-cap": ["error", { capIsNew: false }],
            "no-bitwise": "error",
            "no-caller": "error",
            "no-empty": "error",
            "no-restricted-syntax": mustBeStrict,
            "no-undef": "error",
            "no-use-before-define": "error",
            "quotes": ["error", "double", { allowTemplateLiterals: true }]
        }
    },
    {
        files: ["app/assets/js/**"],
        languageOptions: { sourceType: "script", globals: { ...globals.browser } }
    },
    {
        files: ["test/e2e/**"],
        languageOptions: { globals: { ...globals.browser, ...globals.mocha, cy: false, Cypress: false, expect: false } }
    }
];
