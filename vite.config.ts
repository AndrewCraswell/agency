import { defineConfig } from "vite-plus"

export default defineConfig({
  staged: {
    "*": [
      "node node_modules/vite-plus/bin/vp fmt --no-error-on-unmatched-pattern",
      "node node_modules/vite-plus/bin/vp lint --fix --no-error-on-unmatched-pattern"
    ]
  },
  fmt: {
    printWidth: 120,
    semi: false,
    trailingComma: "none",
    proseWrap: "always",
    sortImports: {
      enabled: true,
      newlinesBetween: false,
      sortSpecifiers: true
    },
    sortPackageJson: false,
    ignorePatterns: [
      "best-practices/**",
      ".agents/skills/**",
      ".claude/skills/**",
      "AGENTS.md",
      "CLAUDE.md",
      ".github/copilot-instructions.md",
      "apps/outstand/src/routeTree.gen.ts",
      "tools/oxlint/anti-slop/**",
      "**/dist/**",
      "**/storybook-static/**",
      "**/coverage/**",
      "**/.refracto/baselines/**",
      "**/docs/**",
      "**/drizzle/migrations/meta/**",
      "**/.trigger/**",
      "**/.data/**",
      "**/next-env.d.ts",
      "**/*.shopify*.html",
      "**/fixtures/golden-vector-export.json",
      "**/fixtures/fr-2024-01-02-metadata.json",
      ".vscode/mcp.json",
      "pnpm-lock.yaml",
      "packages/scoring-circuit/pcb/**"
    ]
  },
  lint: {
    plugins: [
      "eslint",
      "typescript",
      "react",
      "vitest",
      "jsx-a11y",
      "import",
      "oxc",
      "unicorn",
      "promise",
      "react-perf"
    ],
    categories: {
      correctness: "error"
    },
    options: {
      reportUnusedDisableDirectives: "error"
    },
    ignorePatterns: [
      ".agents/skills/**",
      ".claude/skills/**",
      "tools/oxlint/anti-slop/**",
      "**/dist/**",
      "**/node_modules/**",
      "**/storybook-static/**",
      "**/coverage/**",
      "*.cjs",
      "*.js",
      "*.snap",
      "*.md",
      "**/.next/**",
      "**/.trigger/**",
      "apps/blog-writer/app/components/tiptap-extension/**",
      "apps/blog-writer/app/components/tiptap-icons/**",
      "apps/blog-writer/app/components/tiptap-node/**",
      "apps/blog-writer/app/components/tiptap-templates/**",
      "apps/blog-writer/app/components/tiptap-ui/**",
      "apps/blog-writer/app/components/tiptap-ui-primitive/**",
      "apps/blog-writer/app/hooks/**",
      "apps/blog-writer/app/lib/tiptap-utils.ts"
    ],
    jsPlugins: [
      { name: "anti-slop", specifier: "./tools/oxlint/anti-slop/index.ts" },
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      { name: "storybook", specifier: "eslint-plugin-storybook" }
    ],
    overrides: [
      {
        files: ["apps/**/{src,app}/**/*.{ts,tsx,js,jsx}", "packages/*/src/**/*.{ts,tsx,js,jsx}"],
        excludeFiles: [
          "**/*.{test,spec,stories,story}.{ts,tsx,js,jsx}",
          "**/*TestUtils.{ts,tsx,js,jsx}",
          "**/{tests,__tests__,testing,stories,.storybook,test-utils}/**"
        ],
        rules: {
          "no-restricted-imports": [
            "warn",
            {
              patterns: [
                {
                  regex:
                    "(^|/)(stories|testing|__tests__|test-utils)(/|$)|[.](story|stories)([.][cm]?[jt]sx?)?$|TestUtils([.][cm]?[jt]sx?)?$|^@testing-library/",
                  message: "Keep stories and test helpers outside the production import graph."
                }
              ]
            }
          ]
        }
      },
      {
        files: ["**/*.{tsx,jsx}", "**/use[A-Z]*.{ts,js}"],
        rules: {
          "react/no-deriving-state-in-effects": "warn",
          "react/unsupported-syntax": "warn"
        }
      },
      {
        files: ["**/*.{story,stories}.{ts,tsx,js,jsx,mjs,cjs}"],
        rules: {
          "storybook/await-interactions": "error",
          "storybook/context-in-play-function": "error",
          "storybook/default-exports": "error",
          "storybook/hierarchy-separator": "warn",
          "storybook/no-redundant-story-name": "warn",
          "storybook/no-renderer-packages": "error",
          "storybook/prefer-pascal-case": "warn",
          "storybook/story-exports": "error",
          "storybook/use-storybook-expect": "error",
          "storybook/use-storybook-testing-library": "error"
        }
      },
      {
        files: ["**/.storybook/main.{js,cjs,mjs,ts}"],
        rules: { "storybook/no-uninstalled-addons": "error" }
      },
      {
        files: ["packages/refracto/src/contracts/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex:
                    "(^|/)(stories|testing|__tests__|test-utils)(/|$)|[.](story|stories)([.][cm]?[jt]sx?)?$|TestUtils([.][cm]?[jt]sx?)?$|^@testing-library/",
                  message: "Keep stories and test helpers outside the production import graph."
                },
                {
                  group: ["../*"],
                  message: "Contracts import nothing else from Refracto."
                }
              ]
            }
          ]
        }
      },
      {
        files: ["packages/refracto/src/engine/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex:
                    "(^|/)(stories|testing|__tests__|test-utils)(/|$)|[.](story|stories)([.][cm]?[jt]sx?)?$|TestUtils([.][cm]?[jt]sx?)?$|^@testing-library/",
                  message: "Keep stories and test helpers outside the production import graph."
                },
                {
                  group: ["**/adapters/**", "**/project/**", "../config.ts"],
                  message: "The engine depends on contracts only."
                }
              ]
            }
          ]
        }
      },
      {
        files: ["packages/refracto/src/adapters/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex:
                    "(^|/)(stories|testing|__tests__|test-utils)(/|$)|[.](story|stories)([.][cm]?[jt]sx?)?$|TestUtils([.][cm]?[jt]sx?)?$|^@testing-library/",
                  message: "Keep stories and test helpers outside the production import graph."
                },
                {
                  group: ["**/engine/**", "**/project/**", "../config.ts"],
                  message: "Adapters depend on contracts only."
                },
                {
                  group: ["**/adapters/github/**", "./github/**"],
                  message: "Only GitHub's own folder knows GitHub. Ask a contract instead."
                }
              ]
            }
          ]
        }
      },
      {
        files: ["packages/refracto/src/adapters/ciProviders.ts"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex:
                    "(^|/)(stories|testing|__tests__|test-utils)(/|$)|[.](story|stories)([.][cm]?[jt]sx?)?$|TestUtils([.][cm]?[jt]sx?)?$|^@testing-library/",
                  message: "Keep stories and test helpers outside the production import graph."
                },
                {
                  group: ["**/engine/**", "**/project/**", "../config.ts"],
                  message: "Adapters depend on contracts only."
                }
              ]
            }
          ]
        }
      },
      {
        files: ["packages/refracto/src/adapters/github/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex:
                    "(^|/)(stories|testing|__tests__|test-utils)(/|$)|[.](story|stories)([.][cm]?[jt]sx?)?$|TestUtils([.][cm]?[jt]sx?)?$|^@testing-library/",
                  message: "Keep stories and test helpers outside the production import graph."
                },
                {
                  group: ["**/engine/**", "**/project/**", "../../config.ts"],
                  message: "Adapters depend on contracts only."
                }
              ]
            }
          ]
        }
      },
      {
        files: ["packages/refracto/src/project/**", "packages/refracto/src/project.ts"],
        excludeFiles: ["packages/refracto/src/project/follow.ts"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex:
                    "(^|/)(stories|testing|__tests__|test-utils)(/|$)|[.](story|stories)([.][cm]?[jt]sx?)?$|TestUtils([.][cm]?[jt]sx?)?$|^@testing-library/",
                  message: "Keep stories and test helpers outside the production import graph."
                },
                {
                  group: ["**/adapters/github/**", "./github/**"],
                  message: "Only GitHub's own folder knows GitHub. Ask a contract instead."
                }
              ]
            }
          ]
        }
      },
      {
        files: ["packages/refracto-cloudflare/src/**"],
        excludeFiles: [
          "packages/refracto-cloudflare/src/worker.ts",
          "packages/refracto-cloudflare/src/farm/farmWorker.ts",
          "**/*.test.ts"
        ],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex:
                    "(^|/)(stories|testing|__tests__|test-utils)(/|$)|[.](story|stories)([.][cm]?[jt]sx?)?$|TestUtils([.][cm]?[jt]sx?)?$|^@testing-library/",
                  message: "Keep stories and test helpers outside the production import graph."
                },
                {
                  group: ["**/adapters/github/**", "./github/**"],
                  message: "Only GitHub's own folder knows GitHub. Ask a contract instead."
                }
              ]
            }
          ]
        }
      },
      {
        files: ["packages/refracto/src/farm/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex:
                    "(^|/)(stories|testing|__tests__|test-utils)(/|$)|[.](story|stories)([.][cm]?[jt]sx?)?$|TestUtils([.][cm]?[jt]sx?)?$|^@testing-library/",
                  message: "Keep stories and test helpers outside the production import graph."
                },
                {
                  group: ["**/project/**", "**/web/**", "**/review/**", "../config.ts"],
                  message: "A farm depends on contracts, the engine, and adapters only."
                },
                {
                  group: ["**/adapters/github/**", "./github/**"],
                  message: "Only GitHub's own folder knows GitHub. Ask a contract instead."
                }
              ]
            }
          ]
        }
      },
      {
        files: ["packages/refracto/src/review/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex:
                    "(^|/)(stories|testing|__tests__|test-utils)(/|$)|[.](story|stories)([.][cm]?[jt]sx?)?$|TestUtils([.][cm]?[jt]sx?)?$|^@testing-library/",
                  message: "Keep stories and test helpers outside the production import graph."
                },
                {
                  group: ["**/web/**", "**/project/**", "**/adapters/**"],
                  message: "The review server depends on contracts and the engine only."
                }
              ]
            }
          ]
        }
      },
      {
        files: ["packages/refracto/src/web/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex:
                    "(^|/)(stories|testing|__tests__|test-utils)(/|$)|[.](story|stories)([.][cm]?[jt]sx?)?$|TestUtils([.][cm]?[jt]sx?)?$|^@testing-library/",
                  message: "Keep stories and test helpers outside the production import graph."
                },
                {
                  group: [
                    "**/adapters/**",
                    "**/contracts/**",
                    "**/engine/**",
                    "**/demo/**",
                    "**/testing/**",
                    "**/review/local/**",
                    "**/review/handleRequest.ts",
                    "**/review/nodeListener.ts",
                    "**/review/server.ts",
                    "!nuqs/adapters/**"
                  ],
                  message: "The app knows only what the review server sends it."
                },
                {
                  // Folders of the app are called `Project`, too.
                  regex: "[.][.]/project(/|[.]ts$)",
                  caseSensitive: true,
                  message: "The app knows only what the review server sends it."
                }
              ]
            }
          ]
        }
      },
      {
        files: [
          "packages/refracto/src/web/testing/**",
          "packages/refracto/src/**/*.test.{ts,tsx}",
          "packages/refracto/src/web/**/*.stories.tsx"
        ],
        rules: {
          "no-restricted-imports": "off"
        }
      }
    ],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      "typescript/no-unsafe-type-assertion": "warn",
      "typescript/switch-exhaustiveness-check": "warn",
      "anti-slop/no-array-filter-map": "error",
      "anti-slop/no-reduce-accumulator-copy": "error",
      "anti-slop/no-chained-type-assertions": "error",
      "anti-slop/no-conditional-empty-object-spread": "error",
      "anti-slop/no-known-value-widening": "error",
      "anti-slop/no-module-mocking": "error",
      "anti-slop/no-object-parameters": "error",
      "anti-slop/no-reflect-apply": "error",
      "anti-slop/no-reflect-get": "error",
      "anti-slop/no-runtime-typeof": "error",
      "anti-slop/no-unsafe-dictionary-type": "error",
      "anti-slop/no-shape-in-symbol-names": "error",
      "anti-slop/no-unknown-parameters": "error",
      "anti-slop/no-unknown-returns": "error",
      "anti-slop/no-unknown-type-aliases": "error",
      "anti-slop/no-widen-then-assert": "error",
      "anti-slop/require-readable-spacing": "error",
      "anti-slop/require-safety-comment-for-type-assertion": "error",
      "oxc/no-accumulating-spread": "error",
      "typescript/no-explicit-any": "error",
      "typescript/no-inferrable-types": "error",
      "typescript/no-non-null-assertion": "off",
      "typescript/ban-ts-comment": "error",
      "typescript/adjacent-overload-signatures": "error",
      "typescript/no-empty-interface": "error",
      "typescript/no-extra-non-null-assertion": "error",
      "typescript/no-misused-new": "error",
      "typescript/no-namespace": "error",
      "typescript/no-non-null-asserted-optional-chain": "error",
      "typescript/no-this-alias": "error",
      "typescript/no-unnecessary-type-constraint": "error",
      "typescript/prefer-as-const": "error",
      "typescript/prefer-namespace-keyword": "error",
      "typescript/triple-slash-reference": "error",
      "typescript/restrict-plus-operands": "error",
      "typescript/no-for-in-array": "error",
      curly: "error",
      "no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_"
        }
      ],
      "no-extra-boolean-cast": "error",
      "no-caller": "error",
      "no-bitwise": "error",
      "no-constant-condition": "error",
      "no-new-wrappers": "error",
      "no-debugger": "error",
      "no-empty": "error",
      "no-eval": "error",
      "no-new": "error",
      "no-var": "error",
      "prefer-const": "error",
      radix: "error",
      "use-isnan": "error",
      eqeqeq: "error",
      "no-new-func": "error",
      "prefer-rest-params": "error",
      "prefer-spread": "error",
      "for-direction": "error",
      "no-async-promise-executor": "error",
      "no-class-assign": "error",
      "no-compare-neg-zero": "error",
      "no-cond-assign": "error",
      "no-control-regex": "error",
      "no-delete-var": "error",
      "no-dupe-else-if": "error",
      "no-duplicate-case": "error",
      "no-empty-character-class": "error",
      "no-empty-pattern": "error",
      "no-ex-assign": "error",
      "no-fallthrough": "error",
      "no-global-assign": "error",
      "no-inner-declarations": "error",
      "no-invalid-regexp": "error",
      "no-irregular-whitespace": "error",
      "no-misleading-character-class": "error",
      "no-nonoctal-decimal-escape": "error",
      "no-prototype-builtins": "error",
      "no-regex-spaces": "error",
      "no-self-assign": "error",
      "no-shadow-restricted-names": "error",
      "no-sparse-arrays": "error",
      "no-unsafe-finally": "error",
      "no-unsafe-optional-chaining": "error",
      "no-unused-labels": "error",
      "no-useless-backreference": "error",
      "no-useless-escape": "error",
      "no-with": "error",
      "require-yield": "error",
      "no-empty-function": "error",
      "no-loss-of-precision": "error",
      "no-array-constructor": "error",
      "no-implied-eval": "error",
      "no-nested-ternary": "error",
      "no-console": [
        "error",
        {
          allow: ["warn", "error"]
        }
      ],
      "unicorn/prefer-array-find": "error",
      "unicorn/prefer-array-flat": "error",
      "unicorn/prefer-array-flat-map": "error",
      "unicorn/prefer-array-some": "error",
      "unicorn/prefer-includes": "error",
      "unicorn/prefer-logical-operator-over-ternary": "error",
      "unicorn/prefer-structured-clone": "error",
      "unicorn/throw-new-error": "error",
      "unicorn/no-zero-fractions": "error",
      "react/no-danger": "error",
      "react/rules-of-hooks": "error",
      "react/exhaustive-deps": "warn",
      "react/display-name": "error",
      "react/no-unstable-nested-components": "error",
      "react/jsx-key": "error",
      "react/jsx-no-comment-textnodes": "error",
      "react/jsx-no-duplicate-props": "error",
      "react/jsx-no-target-blank": "error",
      "react/jsx-no-undef": "error",
      "react/no-children-prop": "error",
      "react/no-danger-with-children": "error",
      "react/no-direct-mutation-state": "error",
      "react/no-find-dom-node": "error",
      "react/no-is-mounted": "error",
      "react/no-render-return-value": "error",
      "react/no-string-refs": "error",
      "react/no-unescaped-entities": "error",
      "react/no-unknown-property": "error",
      "react/require-render-return": "error",
      "react/react-in-jsx-scope": "off",
      "jsx-a11y/aria-role": "error",
      "jsx-a11y/alt-text": "error",
      "jsx-a11y/anchor-has-content": "error",
      "jsx-a11y/anchor-is-valid": "error",
      "jsx-a11y/aria-activedescendant-has-tabindex": "error",
      "jsx-a11y/aria-props": "error",
      "jsx-a11y/aria-proptypes": "error",
      "jsx-a11y/aria-unsupported-elements": "error",
      "jsx-a11y/autocomplete-valid": "error",
      "jsx-a11y/click-events-have-key-events": "error",
      "jsx-a11y/heading-has-content": "error",
      "jsx-a11y/html-has-lang": "error",
      "jsx-a11y/iframe-has-title": "error",
      "jsx-a11y/img-redundant-alt": "error",
      "jsx-a11y/label-has-associated-control": "error",
      "jsx-a11y/media-has-caption": "error",
      "jsx-a11y/mouse-events-have-key-events": "error",
      "jsx-a11y/no-access-key": "error",
      "jsx-a11y/no-autofocus": "error",
      "jsx-a11y/no-distracting-elements": "error",
      "jsx-a11y/no-noninteractive-tabindex": "error",
      "jsx-a11y/no-redundant-roles": "error",
      "jsx-a11y/no-static-element-interactions": "error",
      "jsx-a11y/role-has-required-aria-props": "error",
      "jsx-a11y/role-supports-aria-props": "error",
      "jsx-a11y/scope": "error",
      "jsx-a11y/tabindex-no-positive": "error"
    }
  }
})
