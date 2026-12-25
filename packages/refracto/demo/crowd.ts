import type { Crowd } from "./fixtures.ts"

const crowd: Crowd = {
  runs: [
    {
      id: "1050",
      title: "Calmer neutral colors",
      branch: "user/lydia/neutral-colors",
      pullRequest: {
        number: 129014,
        url: "https://example.com/pull/129014"
      },
      author: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T22:37:48.000Z",
      tookMs: 68000,
      note: null,
      changes: [
        {
          id: "button--primary",
          title: "Button",
          subtitle: "primary",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "button--primary",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-primary.png",
                width: 154,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-primary--brand.png",
                width: 154,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 24.43,
              areas: [[24, 24, 106, 32]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "button--subtle",
          title: "Button",
          subtitle: "subtle",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "button--subtle",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-subtle.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-subtle.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.6000000000000001,
              areas: [[22, 22, 100, 36]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "button--outline",
          title: "Button",
          subtitle: "outline",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "button--outline",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-outline.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-outline--color.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.18,
              areas: [[24, 24, 96, 32]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "button--icon",
          title: "Button",
          subtitle: "icon",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "button--icon",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-icon.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-icon.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.4,
              areas: [[22, 22, 100, 36]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "button--disabled",
          title: "Button",
          subtitle: "disabled",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "button--disabled",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-disabled.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-disabled.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.4,
              areas: [[22, 22, 100, 36]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "button--small",
          title: "Button",
          subtitle: "small",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "button--small",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-small.png",
                width: 112,
                height: 72,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-small.png",
                width: 112,
                height: 72,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.8,
              areas: [[22, 22, 68, 28]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "button--loading",
          title: "Button",
          subtitle: "loading",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "button--loading",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-loading.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-loading.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.8,
              areas: [[22, 22, 100, 36]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "button--large",
          title: "Button",
          subtitle: "large",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "button--large",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-large.png",
                width: 144,
                height: 88,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-large.png",
                width: 144,
                height: 88,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.2,
              areas: [[22, 22, 100, 44]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "button--compact",
          title: "Button",
          subtitle: "compact",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "button--compact",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-compact.png",
                width: 112,
                height: 72,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-compact.png",
                width: 112,
                height: 72,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.6,
              areas: [[22, 22, 68, 28]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "button--form",
          title: "Button",
          subtitle: "in a form",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "button--form",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-form.png",
                width: 410,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-form.png",
                width: 410,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.6,
              areas: [[22, 22, 366, 80]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [
            {
              id: "button-name button.fui-Button",
              number: 1,
              title: "Icon button has no name",
              rule: "button-name",
              level: "Critical",
              element: "button.fui-Button",
              standard: {
                criterion: "4.1.2",
                level: "A"
              },
              helpUrl: "https://dequeuniversity.com/rules/axe/4.12/button-name",
              advice: "Add an aria-label such as “Send”.",
              isNew: true,
              canAccept: true,
              boxes: {
                "light-d": [[48, 46, 32, 32]]
              }
            },
            {
              id: "aria-required-attr input.fui-Switch__input",
              number: 2,
              title: "Switch is missing its state",
              rule: "aria-required-attr",
              level: "Critical",
              element: "input.fui-Switch__input",
              standard: {
                criterion: "4.1.2",
                level: "A"
              },
              helpUrl: "https://dequeuniversity.com/rules/axe/4.12/aria-required-attr",
              advice: "Set aria-checked to match the switch.",
              isNew: true,
              canAccept: true,
              boxes: {
                "light-d": [[108, 44, 129.1875, 36]]
              }
            },
            {
              id: "color-contrast button.fui-Button",
              number: 3,
              title: "Text is too faint",
              rule: "color-contrast",
              level: "Serious",
              element: "button.fui-Button",
              standard: {
                criterion: "1.4.3",
                level: "AA"
              },
              helpUrl: "https://dequeuniversity.com/rules/axe/4.12/color-contrast",
              advice: "Contrast is 3.79:1 and needs 4.5:1.",
              isNew: false,
              canAccept: true,
              boxes: {
                "light-d": [[265.1875, 46, 96, 32]]
              }
            }
          ],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "button--pair",
          title: "Button",
          subtitle: "next to another",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "button--pair",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-pair--r6.png",
                width: 372,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-pair.png",
                width: 372,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.16,
              areas: [
                [84, 44, 96, 32],
                [192, 44, 96, 32]
              ],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "card--elevated",
          title: "Card",
          subtitle: "elevated",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "card--elevated",
              file: "src/card/card.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/card-elevated.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/card-elevated--color.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.87,
              areas: [[36, 146, 99.8, 36]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "card--filled",
          title: "Card",
          subtitle: "filled",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "card--filled",
              file: "src/card/card.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/card-filled.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/card-filled.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.4,
              areas: [[22, 22, 264, 174]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "card--link",
          title: "Card",
          subtitle: "link",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "card--link",
              file: "src/card/card.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/card-link.png",
                width: 328,
                height: 144,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/card-link.png",
                width: 328,
                height: 144,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.4,
              areas: [[22, 22, 284, 100]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "card--x3",
          title: "Card",
          subtitle: "small",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "card--elevated",
              file: "src/card/card.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/card-elevated.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/card-elevated--color.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.87,
              areas: [[36, 146, 99.8, 36]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "card--x4",
          title: "Card",
          subtitle: "large",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "card--filled",
              file: "src/card/card.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/card-filled.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/card-filled.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.8,
              areas: [[22, 22, 264, 174]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "card--x5",
          title: "Card",
          subtitle: "disabled",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "card--link",
              file: "src/card/card.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/card-link.png",
                width: 328,
                height: 144,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/card-link.png",
                width: 328,
                height: 144,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.2,
              areas: [[22, 22, 284, 100]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "card--x6",
          title: "Card",
          subtitle: "with an icon",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "card--elevated",
              file: "src/card/card.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/card-elevated.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/card-elevated--color.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.87,
              areas: [[36, 146, 99.8, 36]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "card--x7",
          title: "Card",
          subtitle: "long text",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "card--filled",
              file: "src/card/card.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/card-filled.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/card-filled.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.6,
              areas: [[22, 22, 264, 174]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "menu--context",
          title: "Menu",
          subtitle: "context",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menu--context",
              file: "src/menu/menu.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-context.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-context--color.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.41,
              areas: [[24, 24, 96, 32]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "menu--focus",
          title: "Menu",
          subtitle: "focus",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menu--focus",
              file: "src/menu/menu.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-focus.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-focus.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.6000000000000001,
              areas: [[22, 22, 142, 180]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "menu--nested",
          title: "Menu",
          subtitle: "nested",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menu--nested",
              file: "src/menu/menu.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-nested.png",
                width: 319,
                height: 253,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-nested--pad.png",
                width: 319,
                height: 253,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.62,
              areas: [
                [24, 24, 127, 165],
                [168, 164, 116, 54]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "menu--x3",
          title: "Menu",
          subtitle: "small",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menu--context",
              file: "src/menu/menu.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-context.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-context--color.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.41,
              areas: [[24, 24, 96, 32]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "menu--x4",
          title: "Menu",
          subtitle: "large",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menu--focus",
              file: "src/menu/menu.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-focus.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-focus.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.4,
              areas: [[22, 22, 142, 180]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "menu--x5",
          title: "Menu",
          subtitle: "disabled",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menu--nested",
              file: "src/menu/menu.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-nested.png",
                width: 319,
                height: 253,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-nested--pad.png",
                width: 319,
                height: 253,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.62,
              areas: [
                [24, 24, 127, 165],
                [168, 164, 116, 54]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "menu--x6",
          title: "Menu",
          subtitle: "with an icon",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menu--context",
              file: "src/menu/menu.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-context.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-context--color.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.41,
              areas: [[24, 24, 96, 32]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "menu--x7",
          title: "Menu",
          subtitle: "long text",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menu--focus",
              file: "src/menu/menu.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-focus.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-focus.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.2,
              areas: [[22, 22, 142, 180]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "menu--x8",
          title: "Menu",
          subtitle: "right to left",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menu--nested",
              file: "src/menu/menu.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-nested.png",
                width: 319,
                height: 253,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-nested--pad.png",
                width: 319,
                height: 253,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.62,
              areas: [
                [24, 24, 127, 165],
                [168, 164, 116, 54]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "menu--x9",
          title: "Menu",
          subtitle: "hover",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menu--context",
              file: "src/menu/menu.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-context.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-context--color.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.41,
              areas: [[24, 24, 96, 32]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "menu--x10",
          title: "Menu",
          subtitle: "pressed",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menu--focus",
              file: "src/menu/menu.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-focus.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-focus.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3,
              areas: [[22, 22, 142, 180]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "list--default",
          title: "List",
          subtitle: "default",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/list-default.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/list-default--color.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [
                [64, 24, 70.5, 20],
                [64, 71, 80.4, 20],
                [64, 118, 70.2, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "list--x1",
          title: "List",
          subtitle: "small",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/list-default.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/list-default--color.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [
                [64, 24, 70.5, 20],
                [64, 71, 80.4, 20],
                [64, 118, 70.2, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "list--x2",
          title: "List",
          subtitle: "large",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/list-default.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/list-default--color.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [
                [64, 24, 70.5, 20],
                [64, 71, 80.4, 20],
                [64, 118, 70.2, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "list--x3",
          title: "List",
          subtitle: "disabled",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/list-default.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/list-default--color.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [
                [64, 24, 70.5, 20],
                [64, 71, 80.4, 20],
                [64, 118, 70.2, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "list--x4",
          title: "List",
          subtitle: "with an icon",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/list-default.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/list-default--color.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [
                [64, 24, 70.5, 20],
                [64, 71, 80.4, 20],
                [64, 118, 70.2, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "list--x5",
          title: "List",
          subtitle: "long text",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/list-default.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/list-default--color.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [
                [64, 24, 70.5, 20],
                [64, 71, 80.4, 20],
                [64, 118, 70.2, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "list--x6",
          title: "List",
          subtitle: "right to left",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/list-default.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/list-default--color.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [
                [64, 24, 70.5, 20],
                [64, 71, 80.4, 20],
                [64, 118, 70.2, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "list--x7",
          title: "List",
          subtitle: "focus",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/list-default.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/list-default--color.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [
                [64, 24, 70.5, 20],
                [64, 71, 80.4, 20],
                [64, 118, 70.2, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "list--x8",
          title: "List",
          subtitle: "hover",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/list-default.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/list-default--color.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [
                [64, 24, 70.5, 20],
                [64, 71, 80.4, 20],
                [64, 118, 70.2, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "list--x9",
          title: "List",
          subtitle: "pressed",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/list-default.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/list-default--color.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [
                [64, 24, 70.5, 20],
                [64, 71, 80.4, 20],
                [64, 118, 70.2, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "list--x10",
          title: "List",
          subtitle: "empty",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/list-default.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/list-default--color.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [
                [64, 24, 70.5, 20],
                [64, 71, 80.4, 20],
                [64, 118, 70.2, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--default",
          title: "Table",
          subtitle: "default",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--default",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-default.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-default--color.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.4,
              areas: [[24, 24, 380, 134.5]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Header cell"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--quiet",
          title: "Table",
          subtitle: "quiet",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--quiet",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-quiet.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-quiet.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.2000000000000002,
              areas: [[22, 22, 384, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--actions",
          title: "Table",
          subtitle: "actions",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--actions",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-actions.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-actions.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.6,
              areas: [[22, 22, 304, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--wide",
          title: "Table",
          subtitle: "wide",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--wide",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-wide.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-wide.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.6000000000000001,
              areas: [[22, 22, 304, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--x4",
          title: "Table",
          subtitle: "small",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--default",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-default.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-default--color.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.4,
              areas: [[24, 24, 380, 134.5]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Header cell"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--x5",
          title: "Table",
          subtitle: "large",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--quiet",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-quiet.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-quiet.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.4,
              areas: [[22, 22, 384, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--x6",
          title: "Table",
          subtitle: "disabled",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--actions",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-actions.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-actions.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.4,
              areas: [[22, 22, 304, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--x7",
          title: "Table",
          subtitle: "with an icon",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--wide",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-wide.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-wide.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.8,
              areas: [[22, 22, 304, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--x8",
          title: "Table",
          subtitle: "long text",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--default",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-default.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-default--color.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.4,
              areas: [[24, 24, 380, 134.5]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Header cell"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--x9",
          title: "Table",
          subtitle: "right to left",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--quiet",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-quiet.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-quiet.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.2,
              areas: [[22, 22, 384, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--x10",
          title: "Table",
          subtitle: "focus",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--actions",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-actions.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-actions.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.6,
              areas: [[22, 22, 304, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--x11",
          title: "Table",
          subtitle: "hover",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--wide",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-wide.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-wide.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.6,
              areas: [[22, 22, 304, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--x12",
          title: "Table",
          subtitle: "pressed",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--default",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-default.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-default--color.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.4,
              areas: [[24, 24, 380, 134.5]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Header cell"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--x13",
          title: "Table",
          subtitle: "empty",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--quiet",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-quiet.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-quiet.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1,
              areas: [[22, 22, 384, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "dropdown--open",
          title: "Dropdown",
          subtitle: "open",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dropdown--open",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dropdown-open.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dropdown-open--pad.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.07,
              areas: [
                [25, 25, 248, 30],
                [28, 62, 242, 134]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Dropdown"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "dropdown--multiple",
          title: "Dropdown",
          subtitle: "multiple",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dropdown--multiple",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dropdown-multiple.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dropdown-multiple.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.6,
              areas: [[22, 22, 254, 180]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "dropdown--default",
          title: "Dropdown",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dropdown--default",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dropdown-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dropdown-default--line.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.27,
              areas: [[24, 24, 250, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Dropdown"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "dropdown--x3",
          title: "Dropdown",
          subtitle: "small",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dropdown--open",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dropdown-open.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dropdown-open--pad.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.07,
              areas: [
                [25, 25, 248, 30],
                [28, 62, 242, 134]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Dropdown"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "dropdown--x4",
          title: "Dropdown",
          subtitle: "large",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dropdown--multiple",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dropdown-multiple.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dropdown-multiple.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1,
              areas: [[22, 22, 254, 180]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "dropdown--x5",
          title: "Dropdown",
          subtitle: "disabled",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dropdown--default",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dropdown-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dropdown-default--line.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.27,
              areas: [[24, 24, 250, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Dropdown"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "dropdown--x6",
          title: "Dropdown",
          subtitle: "with an icon",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dropdown--open",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dropdown-open.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dropdown-open--pad.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.07,
              areas: [
                [25, 25, 248, 30],
                [28, 62, 242, 134]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Dropdown"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "dropdown--x7",
          title: "Dropdown",
          subtitle: "long text",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dropdown--multiple",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dropdown-multiple.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dropdown-multiple.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.7999999999999998,
              areas: [[22, 22, 254, 180]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "dropdown--x8",
          title: "Dropdown",
          subtitle: "right to left",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dropdown--default",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dropdown-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dropdown-default--line.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.27,
              areas: [[24, 24, 250, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Dropdown"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "tabs--vertical",
          title: "Tabs",
          subtitle: "vertical",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tabs-vertical.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tabs-vertical--pad.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.68,
              areas: [
                [34, 30, 63.5, 20],
                [34, 62, 51.6, 20],
                [34, 94, 31.8, 20],
                [34, 126, 55.5, 20]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Tab"
                },
                {
                  property: "Width",
                  from: "48.2px",
                  to: "51.6px",
                  part: "Tab"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "tabs--x1",
          title: "Tabs",
          subtitle: "small",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tabs-vertical.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tabs-vertical--pad.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.68,
              areas: [
                [34, 30, 63.5, 20],
                [34, 62, 51.6, 20],
                [34, 94, 31.8, 20],
                [34, 126, 55.5, 20]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Tab"
                },
                {
                  property: "Width",
                  from: "48.2px",
                  to: "51.6px",
                  part: "Tab"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "tabs--x2",
          title: "Tabs",
          subtitle: "large",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tabs-vertical.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tabs-vertical--pad.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.68,
              areas: [
                [34, 30, 63.5, 20],
                [34, 62, 51.6, 20],
                [34, 94, 31.8, 20],
                [34, 126, 55.5, 20]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Tab"
                },
                {
                  property: "Width",
                  from: "48.2px",
                  to: "51.6px",
                  part: "Tab"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "tabs--x3",
          title: "Tabs",
          subtitle: "disabled",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tabs-vertical.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tabs-vertical--pad.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.68,
              areas: [
                [34, 30, 63.5, 20],
                [34, 62, 51.6, 20],
                [34, 94, 31.8, 20],
                [34, 126, 55.5, 20]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Tab"
                },
                {
                  property: "Width",
                  from: "48.2px",
                  to: "51.6px",
                  part: "Tab"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "tabs--x4",
          title: "Tabs",
          subtitle: "with an icon",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tabs-vertical.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tabs-vertical--pad.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.68,
              areas: [
                [34, 30, 63.5, 20],
                [34, 62, 51.6, 20],
                [34, 94, 31.8, 20],
                [34, 126, 55.5, 20]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Tab"
                },
                {
                  property: "Width",
                  from: "48.2px",
                  to: "51.6px",
                  part: "Tab"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "tabs--x5",
          title: "Tabs",
          subtitle: "long text",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tabs-vertical.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tabs-vertical--pad.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.68,
              areas: [
                [34, 30, 63.5, 20],
                [34, 62, 51.6, 20],
                [34, 94, 31.8, 20],
                [34, 126, 55.5, 20]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Tab"
                },
                {
                  property: "Width",
                  from: "48.2px",
                  to: "51.6px",
                  part: "Tab"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "tabs--x6",
          title: "Tabs",
          subtitle: "right to left",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tabs-vertical.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tabs-vertical--pad.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.68,
              areas: [
                [34, 30, 63.5, 20],
                [34, 62, 51.6, 20],
                [34, 94, 31.8, 20],
                [34, 126, 55.5, 20]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Tab"
                },
                {
                  property: "Width",
                  from: "48.2px",
                  to: "51.6px",
                  part: "Tab"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "tabs--x7",
          title: "Tabs",
          subtitle: "focus",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tabs-vertical.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tabs-vertical--pad.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.68,
              areas: [
                [34, 30, 63.5, 20],
                [34, 62, 51.6, 20],
                [34, 94, 31.8, 20],
                [34, 126, 55.5, 20]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Tab"
                },
                {
                  property: "Width",
                  from: "48.2px",
                  to: "51.6px",
                  part: "Tab"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "tabs--x8",
          title: "Tabs",
          subtitle: "hover",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tabs-vertical.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tabs-vertical--pad.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.68,
              areas: [
                [34, 30, 63.5, 20],
                [34, 62, 51.6, 20],
                [34, 94, 31.8, 20],
                [34, 126, 55.5, 20]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Tab"
                },
                {
                  property: "Width",
                  from: "48.2px",
                  to: "51.6px",
                  part: "Tab"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "tabs--x9",
          title: "Tabs",
          subtitle: "pressed",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tabs-vertical.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tabs-vertical--pad.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.68,
              areas: [
                [34, 30, 63.5, 20],
                [34, 62, 51.6, 20],
                [34, 94, 31.8, 20],
                [34, 126, 55.5, 20]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Tab"
                },
                {
                  property: "Width",
                  from: "48.2px",
                  to: "51.6px",
                  part: "Tab"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "dialog--default",
          title: "Dialog",
          subtitle: "default",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--default",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-default.png",
                width: 488,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-default.png",
                width: 488,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.2,
              areas: [[22, 22, 444, 174]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: {
            hasFailed: true,
            message: {
              title: "The interaction test failed",
              details: "expected “Submit form?” to equal “Success”\nWaited 5,000 ms for the heading to change"
            },
            details: {
              durationMs: 5276,
              renderMs: 12,
              steps: [
                {
                  label: "Click “Submit form”",
                  status: "passed",
                  durationMs: 34,
                  depth: 0
                },
                {
                  label: "Wait for the dialog",
                  status: "passed",
                  durationMs: 210,
                  depth: 0
                },
                {
                  label: "Expect “Success”",
                  status: "failed",
                  durationMs: 5020,
                  depth: 0
                },
                {
                  label: "Check the toast",
                  status: "skipped",
                  durationMs: null,
                  depth: 0
                },
                {
                  label: "Reset the form",
                  status: "skipped",
                  durationMs: null,
                  depth: 0
                }
              ],
              leftOutCount: 0,
              failure: {
                error: "AssertionError",
                expected: "heading “Success”",
                received: "heading “Submit form?”",
                stack: ["at play (src/components/Dialog/Dialog.stories.tsx:42)", "at runStep (src/testing/play.ts:88)"],
                file: "src/components/Dialog/Dialog.stories.tsx",
                line: 42
              }
            }
          },
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--focus",
          title: "Dialog",
          subtitle: "focus",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--focus",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.6,
              areas: [[22, 22, 444, 162]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--confirm",
          title: "Dialog",
          subtitle: "confirm",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--confirm",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-confirm.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-confirm--color.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.42,
              areas: [
                [49, 49, 350, 32],
                [47, 87, 394, 32],
                [239, 125, 96, 32]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Dialog title"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--x3",
          title: "Dialog",
          subtitle: "small",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--default",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-default.png",
                width: 488,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-default.png",
                width: 488,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3,
              areas: [[22, 22, 444, 174]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--x4",
          title: "Dialog",
          subtitle: "large",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--focus",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1,
              areas: [[22, 22, 444, 162]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--x5",
          title: "Dialog",
          subtitle: "disabled",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--confirm",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-confirm.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-confirm--color.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.42,
              areas: [
                [49, 49, 350, 32],
                [47, 87, 394, 32],
                [239, 125, 96, 32]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Dialog title"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--x6",
          title: "Dialog",
          subtitle: "with an icon",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--default",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-default.png",
                width: 488,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-default.png",
                width: 488,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.4,
              areas: [[22, 22, 444, 174]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--x7",
          title: "Dialog",
          subtitle: "long text",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--focus",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.7999999999999998,
              areas: [[22, 22, 444, 162]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--x8",
          title: "Dialog",
          subtitle: "right to left",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--confirm",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-confirm.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-confirm--color.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.42,
              areas: [
                [49, 49, 350, 32],
                [47, 87, 394, 32],
                [239, 125, 96, 32]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Dialog title"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "persona--default",
          title: "Persona",
          subtitle: "default",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "persona--default",
              file: "src/persona/persona.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/persona-default.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/persona-default--color.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.15,
              areas: [[64, 24, 70.2, 20]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "persona--x1",
          title: "Persona",
          subtitle: "small",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "persona--default",
              file: "src/persona/persona.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/persona-default.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/persona-default--color.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.15,
              areas: [[64, 24, 70.2, 20]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "persona--x2",
          title: "Persona",
          subtitle: "large",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "persona--default",
              file: "src/persona/persona.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/persona-default.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/persona-default--color.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.15,
              areas: [[64, 24, 70.2, 20]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "persona--x3",
          title: "Persona",
          subtitle: "disabled",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "persona--default",
              file: "src/persona/persona.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/persona-default.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/persona-default--color.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.15,
              areas: [[64, 24, 70.2, 20]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "persona--x4",
          title: "Persona",
          subtitle: "with an icon",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "persona--default",
              file: "src/persona/persona.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/persona-default.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/persona-default--color.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.15,
              areas: [[64, 24, 70.2, 20]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "persona--x5",
          title: "Persona",
          subtitle: "long text",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "persona--default",
              file: "src/persona/persona.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/persona-default.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/persona-default--color.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.15,
              areas: [[64, 24, 70.2, 20]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "badge--danger",
          title: "Badge",
          subtitle: "danger",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "badge--danger",
              file: "src/badge/badge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/badge-danger.png",
                width: 201,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/badge-danger.png",
                width: 201,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.4,
              areas: [[22, 22, 157, 24]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "rejected"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "badge--square",
          title: "Badge",
          subtitle: "square",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "badge--square",
              file: "src/badge/badge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/badge-square.png",
                width: 133,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/badge-square.png",
                width: 133,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.4,
              areas: [[22, 22, 89, 24]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "rejected"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "badge--x2",
          title: "Badge",
          subtitle: "small",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "badge--danger",
              file: "src/badge/badge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/badge-danger.png",
                width: 201,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/badge-danger.png",
                width: 201,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.7999999999999998,
              areas: [[22, 22, 157, 24]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "rejected"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "badge--x3",
          title: "Badge",
          subtitle: "large",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "badge--square",
              file: "src/badge/badge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/badge-square.png",
                width: 133,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/badge-square.png",
                width: 133,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.1999999999999997,
              areas: [[22, 22, 89, 24]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "badge--x4",
          title: "Badge",
          subtitle: "disabled",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "badge--danger",
              file: "src/badge/badge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/badge-danger.png",
                width: 201,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/badge-danger.png",
                width: 201,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.2000000000000002,
              areas: [[22, 22, 157, 24]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "badge--x5",
          title: "Badge",
          subtitle: "with an icon",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "badge--square",
              file: "src/badge/badge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/badge-square.png",
                width: 133,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/badge-square.png",
                width: 133,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.6,
              areas: [[22, 22, 89, 24]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "badge--x6",
          title: "Badge",
          subtitle: "long text",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "badge--danger",
              file: "src/badge/badge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/badge-danger.png",
                width: 201,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/badge-danger.png",
                width: 201,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.6000000000000001,
              areas: [[22, 22, 157, 24]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "badge--x7",
          title: "Badge",
          subtitle: "right to left",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "badge--square",
              file: "src/badge/badge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/badge-square.png",
                width: 133,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/badge-square.png",
                width: 133,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2,
              areas: [[22, 22, 89, 24]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "badge--x8",
          title: "Badge",
          subtitle: "focus",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "badge--danger",
              file: "src/badge/badge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/badge-danger.png",
                width: 201,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/badge-danger.png",
                width: 201,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.4,
              areas: [[22, 22, 157, 24]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "badge--x9",
          title: "Badge",
          subtitle: "hover",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "badge--square",
              file: "src/badge/badge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/badge-square.png",
                width: 133,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/badge-square.png",
                width: 133,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.4,
              areas: [[22, 22, 89, 24]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "input--default",
          title: "Input",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "input--default",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-default.png",
                width: 288,
                height: 106,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/input-default--line.png",
                width: 288,
                height: 106,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.96,
              areas: [[24, 50, 240, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Input"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "input--error",
          title: "Input",
          subtitle: "error",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "input--error",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-error.png",
                width: 308,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/input-error--pad.png",
                width: 308,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.28,
              areas: [
                [24, 30.5, 68.5, 10],
                [38, 60.5, 84, 11.5]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Width",
                  from: "64.7px",
                  to: "69.7px",
                  part: "Label"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [
            {
              id: "aria-valid-attr-value input.fui-Input__input",
              number: 1,
              title: "Error isn’t linked to its input",
              rule: "aria-valid-attr-value",
              level: "Critical",
              element: "input.fui-Input__input",
              standard: {
                criterion: "4.1.2",
                level: "A"
              },
              helpUrl: "https://dequeuniversity.com/rules/axe/4.12/aria-valid-attr-value",
              advice: "Point aria-describedby at the error message.",
              isNew: true,
              canAccept: true,
              boxes: {
                "light-d": []
              }
            }
          ],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "input--inline",
          title: "Input",
          subtitle: "inline",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "input--inline",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-inline--r6.png",
                width: 328,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/input-inline.png",
                width: 328,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.17,
              areas: [[116.4, 24, 187.6, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "input--x3",
          title: "Input",
          subtitle: "small",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "input--default",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-default.png",
                width: 288,
                height: 106,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/input-default--line.png",
                width: 288,
                height: 106,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.96,
              areas: [[24, 50, 240, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Input"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "input--x4",
          title: "Input",
          subtitle: "large",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "input--error",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-error.png",
                width: 308,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/input-error--pad.png",
                width: 308,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.28,
              areas: [
                [24, 30.5, 68.5, 10],
                [38, 60.5, 84, 11.5]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Width",
                  from: "64.7px",
                  to: "69.7px",
                  part: "Label"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "input--x5",
          title: "Input",
          subtitle: "disabled",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "input--inline",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-inline--r6.png",
                width: 328,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/input-inline.png",
                width: 328,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.17,
              areas: [[116.4, 24, 187.6, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "input--x6",
          title: "Input",
          subtitle: "with an icon",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "input--default",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-default.png",
                width: 288,
                height: 106,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/input-default--line.png",
                width: 288,
                height: 106,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.96,
              areas: [[24, 50, 240, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Input"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "input--x7",
          title: "Input",
          subtitle: "long text",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "input--error",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-error.png",
                width: 308,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/input-error--pad.png",
                width: 308,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.28,
              areas: [
                [24, 30.5, 68.5, 10],
                [38, 60.5, 84, 11.5]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Width",
                  from: "64.7px",
                  to: "69.7px",
                  part: "Label"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "input--x8",
          title: "Input",
          subtitle: "right to left",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "input--inline",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-inline--r6.png",
                width: 328,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/input-inline.png",
                width: 328,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.17,
              areas: [[116.4, 24, 187.6, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "input--x9",
          title: "Input",
          subtitle: "focus",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "input--default",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-default.png",
                width: 288,
                height: 106,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/input-default--line.png",
                width: 288,
                height: 106,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.96,
              areas: [[24, 50, 240, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Input"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "input--x10",
          title: "Input",
          subtitle: "hover",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "input--error",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-error.png",
                width: 308,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/input-error--pad.png",
                width: 308,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.28,
              areas: [
                [24, 30.5, 68.5, 10],
                [38, 60.5, 84, 11.5]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Width",
                  from: "64.7px",
                  to: "69.7px",
                  part: "Label"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "messagebar--default",
          title: "Message bar",
          subtitle: "default",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "messagebar--default",
              file: "src/messagebar/messagebar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/messagebar-default.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/messagebar-default--color.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.72,
              areas: [
                [65, 32, 278, 20],
                [65, 76, 278, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Message bar body"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "messagebar--x1",
          title: "Message bar",
          subtitle: "small",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "messagebar--default",
              file: "src/messagebar/messagebar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/messagebar-default.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/messagebar-default--color.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.72,
              areas: [
                [65, 32, 278, 20],
                [65, 76, 278, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Message bar body"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "messagebar--x2",
          title: "Message bar",
          subtitle: "large",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "messagebar--default",
              file: "src/messagebar/messagebar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/messagebar-default.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/messagebar-default--color.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.72,
              areas: [
                [65, 32, 278, 20],
                [65, 76, 278, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Message bar body"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "messagebar--x3",
          title: "Message bar",
          subtitle: "disabled",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "messagebar--default",
              file: "src/messagebar/messagebar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/messagebar-default.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/messagebar-default--color.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.72,
              areas: [
                [65, 32, 278, 20],
                [65, 76, 278, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Message bar body"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "messagebar--x4",
          title: "Message bar",
          subtitle: "with an icon",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "messagebar--default",
              file: "src/messagebar/messagebar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/messagebar-default.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/messagebar-default--color.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.72,
              areas: [
                [65, 32, 278, 20],
                [65, 76, 278, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Message bar body"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "messagebar--x5",
          title: "Message bar",
          subtitle: "long text",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "messagebar--default",
              file: "src/messagebar/messagebar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/messagebar-default.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/messagebar-default--color.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.72,
              areas: [
                [65, 32, 278, 20],
                [65, 76, 278, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Message bar body"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "messagebar--x6",
          title: "Message bar",
          subtitle: "right to left",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "messagebar--default",
              file: "src/messagebar/messagebar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/messagebar-default.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/messagebar-default--color.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.72,
              areas: [
                [65, 32, 278, 20],
                [65, 76, 278, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Message bar body"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "messagebar--x7",
          title: "Message bar",
          subtitle: "focus",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "messagebar--default",
              file: "src/messagebar/messagebar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/messagebar-default.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/messagebar-default--color.png",
                width: 368,
                height: 128,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.72,
              areas: [
                [65, 32, 278, 20],
                [65, 76, 278, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Message bar body"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "toast--success",
          title: "Toast",
          subtitle: "success",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "toast--success",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/toast-success.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-success--color.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.47,
              areas: [[61, 37, 196, 46]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: {
            evidence: "5 of the last 50 runs"
          },
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "toast--warning",
          title: "Toast",
          subtitle: "warning",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "toast--warning",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/toast-warning.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-warning.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.6,
              areas: [[22, 22, 296, 76]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "toast--x2",
          title: "Toast",
          subtitle: "small",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "toast--success",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/toast-success.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-success--color.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.47,
              areas: [[61, 37, 196, 46]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "toast--x3",
          title: "Toast",
          subtitle: "large",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "toast--warning",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/toast-warning.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-warning.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3,
              areas: [[22, 22, 296, 76]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "toast--x4",
          title: "Toast",
          subtitle: "disabled",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "toast--success",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/toast-success.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-success--color.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.47,
              areas: [[61, 37, 196, 46]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "toast--x5",
          title: "Toast",
          subtitle: "with an icon",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "toast--warning",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/toast-warning.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-warning.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.4,
              areas: [[22, 22, 296, 76]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "toast--x6",
          title: "Toast",
          subtitle: "long text",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "toast--success",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/toast-success.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-success--color.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.47,
              areas: [[61, 37, 196, 46]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "toast--x7",
          title: "Toast",
          subtitle: "right to left",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "toast--warning",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/toast-warning.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-warning.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.7999999999999998,
              areas: [[22, 22, 296, 76]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "toast--x8",
          title: "Toast",
          subtitle: "focus",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "toast--success",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/toast-success.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-success--color.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.47,
              areas: [[61, 37, 196, 46]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "select--default",
          title: "Select",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "select--default",
              file: "src/select/select.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/select-default--r6.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/select-default.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.22,
              areas: [[24, 24, 200, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Select"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "select--x1",
          title: "Select",
          subtitle: "small",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "select--default",
              file: "src/select/select.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/select-default--r6.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/select-default.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.22,
              areas: [[24, 24, 200, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Select"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "select--x2",
          title: "Select",
          subtitle: "large",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "select--default",
              file: "src/select/select.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/select-default--r6.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/select-default.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.22,
              areas: [[24, 24, 200, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Select"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "select--x3",
          title: "Select",
          subtitle: "disabled",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "select--default",
              file: "src/select/select.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/select-default--r6.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/select-default.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.22,
              areas: [[24, 24, 200, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Select"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "searchbox--default",
          title: "Search box",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "searchbox--default",
              file: "src/searchbox/searchbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/searchbox-default--r6.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/searchbox-default.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.21,
              areas: [[24, 24, 220, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "searchbox--x1",
          title: "Search box",
          subtitle: "small",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "searchbox--default",
              file: "src/searchbox/searchbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/searchbox-default--r6.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/searchbox-default.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.21,
              areas: [[24, 24, 220, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "searchbox--x2",
          title: "Search box",
          subtitle: "large",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "searchbox--default",
              file: "src/searchbox/searchbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/searchbox-default--r6.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/searchbox-default.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.21,
              areas: [[24, 24, 220, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "searchbox--x3",
          title: "Search box",
          subtitle: "disabled",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "searchbox--default",
              file: "src/searchbox/searchbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/searchbox-default--r6.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/searchbox-default.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.21,
              areas: [[24, 24, 220, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "searchbox--x4",
          title: "Search box",
          subtitle: "with an icon",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "searchbox--default",
              file: "src/searchbox/searchbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/searchbox-default--r6.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/searchbox-default.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.21,
              areas: [[24, 24, 220, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "accordion--open",
          title: "Accordion",
          subtitle: "open",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "accordion--open",
              file: "src/accordion/accordion.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/accordion-open.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/accordion-open--color.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.84,
              areas: [[24, 24, 280, 108]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Accordion header"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        },
        {
          id: "accordion--headings",
          title: "Accordion",
          subtitle: "headings",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "accordion--headings",
              file: "src/accordion/accordion.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/accordion-headings.png",
                width: 328,
                height: 172,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/accordion-headings.png",
                width: 328,
                height: 172,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.8,
              areas: [[22, 22, 284, 128]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        },
        {
          id: "accordion--x2",
          title: "Accordion",
          subtitle: "small",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "accordion--open",
              file: "src/accordion/accordion.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/accordion-open.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/accordion-open--color.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.84,
              areas: [[24, 24, 280, 108]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Accordion header"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        },
        {
          id: "accordion--x3",
          title: "Accordion",
          subtitle: "large",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "accordion--headings",
              file: "src/accordion/accordion.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/accordion-headings.png",
                width: 328,
                height: 172,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/accordion-headings.png",
                width: 328,
                height: 172,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.2,
              areas: [[22, 22, 284, 128]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        },
        {
          id: "accordion--x4",
          title: "Accordion",
          subtitle: "disabled",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "accordion--open",
              file: "src/accordion/accordion.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/accordion-open.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/accordion-open--color.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.84,
              areas: [[24, 24, 280, 108]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Accordion header"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        },
        {
          id: "combobox--default",
          title: "Combobox",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "combobox--default",
              file: "src/combobox/combobox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/combobox-default--r6.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/combobox-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.18,
              areas: [[24, 24, 250, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Combobox"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "combobox--x1",
          title: "Combobox",
          subtitle: "small",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "combobox--default",
              file: "src/combobox/combobox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/combobox-default--r6.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/combobox-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.18,
              areas: [[24, 24, 250, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Combobox"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "combobox--x2",
          title: "Combobox",
          subtitle: "large",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "combobox--default",
              file: "src/combobox/combobox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/combobox-default--r6.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/combobox-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.18,
              areas: [[24, 24, 250, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Combobox"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "combobox--x3",
          title: "Combobox",
          subtitle: "disabled",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "combobox--default",
              file: "src/combobox/combobox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/combobox-default--r6.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/combobox-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.18,
              areas: [[24, 24, 250, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Combobox"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "combobox--x4",
          title: "Combobox",
          subtitle: "with an icon",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "combobox--default",
              file: "src/combobox/combobox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/combobox-default--r6.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/combobox-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.18,
              areas: [[24, 24, 250, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Combobox"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "combobox--x5",
          title: "Combobox",
          subtitle: "long text",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "combobox--default",
              file: "src/combobox/combobox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/combobox-default--r6.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/combobox-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.18,
              areas: [[24, 24, 250, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Combobox"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "combobox--x6",
          title: "Combobox",
          subtitle: "right to left",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "combobox--default",
              file: "src/combobox/combobox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/combobox-default--r6.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/combobox-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.18,
              areas: [[24, 24, 250, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Combobox"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "combobox--x7",
          title: "Combobox",
          subtitle: "focus",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "combobox--default",
              file: "src/combobox/combobox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/combobox-default--r6.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/combobox-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.18,
              areas: [[24, 24, 250, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Combobox"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "combobox--x8",
          title: "Combobox",
          subtitle: "hover",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "combobox--default",
              file: "src/combobox/combobox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/combobox-default--r6.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/combobox-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.18,
              areas: [[24, 24, 250, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Combobox"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "link--default",
          title: "Link",
          subtitle: "default",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "link--default",
              file: "src/link/link.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/link-default.png",
                width: 216,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/link-default--pad.png",
                width: 204,
                height: 65,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 7.36,
              areas: [[24, 24, 167.6, 19]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Text"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "link--inline",
          title: "Link",
          subtitle: "inline",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "link--inline",
              file: "src/link/link.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/link-inline.png",
                width: 327,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/link-inline.png",
                width: 327,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3,
              areas: [[22, 22, 283, 23]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "link--x2",
          title: "Link",
          subtitle: "small",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "link--default",
              file: "src/link/link.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/link-default.png",
                width: 216,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/link-default--pad.png",
                width: 204,
                height: 65,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 7.36,
              areas: [[24, 24, 167.6, 19]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Text"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "link--x3",
          title: "Link",
          subtitle: "large",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "link--inline",
              file: "src/link/link.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/link-inline.png",
                width: 327,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/link-inline.png",
                width: 327,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.4,
              areas: [[22, 22, 283, 23]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "link--x4",
          title: "Link",
          subtitle: "disabled",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "link--default",
              file: "src/link/link.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/link-default.png",
                width: 216,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/link-default--pad.png",
                width: 204,
                height: 65,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 7.36,
              areas: [[24, 24, 167.6, 19]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Text"
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "link--x5",
          title: "Link",
          subtitle: "with an icon",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "link--inline",
              file: "src/link/link.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/link-inline.png",
                width: 327,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/link-inline.png",
                width: 327,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.7999999999999998,
              areas: [[22, 22, 283, 23]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1060",
      title: "Tighter list rows",
      branch: "user/daisy/tighter-list-rows",
      pullRequest: {
        number: 129020,
        url: "https://example.com/pull/129020"
      },
      author: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T22:41:48.000Z",
      tookMs: 40000,
      note: null,
      changes: [
        {
          id: "list--default",
          title: "List",
          subtitle: "default",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/list-default.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/list-default--color.png",
                width: 248,
                height: 179,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [
                [64, 24, 70.5, 20],
                [64, 71, 80.4, 20],
                [64, 118, 70.2, 20]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "tree--nested",
          title: "Tree",
          subtitle: "nested",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tree--nested",
              file: "src/tree/tree.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tree-nested.png",
                width: 278,
                height: 148,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tree-nested.png",
                width: 278,
                height: 148,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.7999999999999998,
              areas: [[22, 22, 234, 104]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        },
        {
          id: "tree--actions",
          title: "Tree",
          subtitle: "actions",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tree--actions",
              file: "src/tree/tree.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tree-actions.png",
                width: 298,
                height: 148,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tree-actions.png",
                width: 298,
                height: 148,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.1999999999999997,
              areas: [[22, 22, 254, 104]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        },
        {
          id: "tree--y3",
          title: "Tree",
          subtitle: "with an icon",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tree--actions",
              file: "src/tree/tree.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tree-actions.png",
                width: 298,
                height: 148,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tree-actions.png",
                width: 298,
                height: 148,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.2000000000000002,
              areas: [[22, 22, 254, 104]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1061",
      title: "New avatar sizes",
      branch: "user/robert/new-avatar-sizes",
      pullRequest: {
        number: 129021,
        url: "https://example.com/pull/129021"
      },
      author: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T22:34:48.000Z",
      tookMs: 40000,
      note: null,
      changes: [
        {
          id: "avatargroup--stacked",
          title: "Avatar group",
          subtitle: "stacked",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "avatargroup--stacked",
              file: "src/avatargroup/avatargroup.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/avatargroup-stacked.png",
                width: 192,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/avatargroup-stacked.png",
                width: 192,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.4,
              areas: [[22, 22, 148, 36]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "persona--default",
          title: "Persona",
          subtitle: "default",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "persona--default",
              file: "src/persona/persona.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/persona-default.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/persona-default--color.png",
                width: 185,
                height: 82,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.15,
              areas: [[64, 24, 70.2, 20]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Persona"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "avatar--default",
          title: "Avatar",
          subtitle: "default",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "avatar--default",
              file: "src/avatar/avatar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/avatar-default.png",
                width: 192,
                height: 88,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/avatar-default.png",
                width: 192,
                height: 88,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.1999999999999997,
              areas: [[22, 22, 148, 44]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "avatar--y3",
          title: "Avatar",
          subtitle: "with an icon",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "avatar--default",
              file: "src/avatar/avatar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/avatar-default.png",
                width: 192,
                height: 88,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/avatar-default.png",
                width: 192,
                height: 88,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.2000000000000002,
              areas: [[22, 22, 148, 44]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "avatar--y4",
          title: "Avatar",
          subtitle: "long text",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "avatar--default",
              file: "src/avatar/avatar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/avatar-default.png",
                width: 192,
                height: 88,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/avatar-default.png",
                width: 192,
                height: 88,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.6,
              areas: [[22, 22, 148, 44]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "avatar--y5",
          title: "Avatar",
          subtitle: "right to left",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "avatar--default",
              file: "src/avatar/avatar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/avatar-default.png",
                width: 192,
                height: 88,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/avatar-default.png",
                width: 192,
                height: 88,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.6000000000000001,
              areas: [[22, 22, 148, 44]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "avatar--y6",
          title: "Avatar",
          subtitle: "focus",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "avatar--default",
              file: "src/avatar/avatar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/avatar-default.png",
                width: 192,
                height: 88,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/avatar-default.png",
                width: 192,
                height: 88,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2,
              areas: [[22, 22, 148, 44]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1062",
      title: "Drop old shadows",
      branch: "user/mona/drop-old-shadows",
      pullRequest: {
        number: 129022,
        url: "https://example.com/pull/129022"
      },
      author: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T22:19:48.000Z",
      tookMs: 40000,
      note: null,
      changes: [
        {
          id: "card--elevated",
          title: "Card",
          subtitle: "elevated",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "card--elevated",
              file: "src/card/card.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/card-elevated.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/card-elevated--color.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.87,
              areas: [[36, 146, 99.8, 36]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          }
        },
        {
          id: "menu--context",
          title: "Menu",
          subtitle: "context",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menu--context",
              file: "src/menu/menu.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-context.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-context--color.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.41,
              areas: [[24, 24, 96, 32]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "dialog--confirm",
          title: "Dialog",
          subtitle: "confirm",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--confirm",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-confirm.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-confirm--color.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.42,
              areas: [
                [49, 49, 350, 32],
                [47, 87, 394, 32],
                [239, 125, 96, 32]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Dialog title"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "popover--open",
          title: "Popover",
          subtitle: "open",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "popover--open",
              file: "src/popover/popover.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/popover-open--r6.png",
                width: 251,
                height: 166,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/popover-open.png",
                width: 251,
                height: 166,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.12,
              areas: [
                [77, 24, 96, 32],
                [24, 64, 202.3, 78]
              ],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "toast--success",
          title: "Toast",
          subtitle: "success",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "toast--success",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/toast-success.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-success--color.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.47,
              areas: [[61, 37, 196, 46]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: {
            evidence: "5 of the last 50 runs"
          },
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dropdown--open",
          title: "Dropdown",
          subtitle: "open",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dropdown--open",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dropdown-open.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dropdown-open--pad.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.07,
              areas: [
                [25, 25, 248, 30],
                [28, 62, 242, 134]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Dropdown"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "tooltip--bottom",
          title: "Tooltip",
          subtitle: "bottom",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tooltip--bottom",
              file: "src/tooltip/tooltip.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tooltip-bottom.png",
                width: 135,
                height: 118,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tooltip-bottom.png",
                width: 135,
                height: 118,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2,
              areas: [[22, 22, 91, 74]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: {
            evidence: "3 of the last 50 runs"
          },
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "teaching--default",
          title: "Teaching popover",
          subtitle: "default",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "teaching--default",
              file: "src/teaching/teaching.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/teaching-default.png",
                width: 288,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/teaching-default.png",
                width: 288,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.4,
              areas: [[22, 22, 244, 112]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "drawer--wide",
          title: "Drawer",
          subtitle: "wide",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "drawer--wide",
              file: "src/drawer/drawer.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/drawer-wide.png",
                width: 368,
                height: 238,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/drawer-wide.png",
                width: 368,
                height: 238,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.4,
              areas: [[22, 22, 324, 194]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1063",
      title: "Taller table header",
      branch: "user/lydia/taller-table-header",
      pullRequest: {
        number: 129023,
        url: "https://example.com/pull/129023"
      },
      author: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T21:55:00.000Z",
      tookMs: 40000,
      note: null,
      changes: [
        {
          id: "table--default",
          title: "Table",
          subtitle: "default",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--default",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-default.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-default--color.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.4,
              areas: [[24, 24, 380, 134.5]],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Header cell"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "grid--sticky",
          title: "Table",
          subtitle: "sticky",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "grid--sticky",
              file: "src/grid/grid.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/grid-sticky.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/grid-sticky.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.7999999999999998,
              areas: [[22, 22, 384, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--quiet",
          title: "Table",
          subtitle: "quiet",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--quiet",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-quiet.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-quiet.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.1999999999999997,
              areas: [[22, 22, 384, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--wide",
          title: "Table",
          subtitle: "wide",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--wide",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-wide.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-wide.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.2000000000000002,
              areas: [[22, 22, 304, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "table--actions",
          title: "Table",
          subtitle: "actions",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "table--actions",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-actions.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-actions.png",
                width: 348,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.6,
              areas: [[22, 22, 304, 139]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1064",
      title: "Rename danger badge",
      branch: "user/robert/rename-danger-badge",
      pullRequest: {
        number: 129024,
        url: "https://example.com/pull/129024"
      },
      author: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T20:55:00.000Z",
      tookMs: 40000,
      note: null,
      changes: [
        {
          id: "badge--danger",
          title: "Badge",
          subtitle: "danger",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "badge--danger",
              file: "src/badge/badge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/badge-danger.png",
                width: 201,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/badge-danger.png",
                width: 201,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.4,
              areas: [[22, 22, 157, 24]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        },
        {
          id: "badge--square",
          title: "Badge",
          subtitle: "square",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "badge--square",
              file: "src/badge/badge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/badge-square.png",
                width: 133,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/badge-square.png",
                width: 133,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.7999999999999998,
              areas: [[22, 22, 89, 24]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          }
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1065",
      title: "Wider dialogs",
      branch: "user/kat/wider-dialogs",
      pullRequest: {
        number: 129025,
        url: "https://example.com/pull/129025"
      },
      author: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T20:55:00.000Z",
      tookMs: 40000,
      note: null,
      changes: [
        {
          id: "dialog--default",
          title: "Dialog",
          subtitle: "default",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--default",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-default.png",
                width: 488,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-default.png",
                width: 488,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.4,
              areas: [[22, 22, 444, 174]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--confirm",
          title: "Dialog",
          subtitle: "confirm",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--confirm",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-confirm.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-confirm--color.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.42,
              areas: [
                [49, 49, 350, 32],
                [47, 87, 394, 32],
                [239, 125, 96, 32]
              ],
              styles: [
                {
                  property: "Text color",
                  from: "#424242",
                  to: "#242424",
                  part: "Dialog title"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--focus",
          title: "Dialog",
          subtitle: "focus",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--focus",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.1999999999999997,
              areas: [[22, 22, 444, 162]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--y3",
          title: "Dialog",
          subtitle: "with an icon",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--focus",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.2000000000000002,
              areas: [[22, 22, 444, 162]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--y4",
          title: "Dialog",
          subtitle: "long text",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--focus",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.6,
              areas: [[22, 22, 444, 162]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--y5",
          title: "Dialog",
          subtitle: "right to left",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--focus",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.6000000000000001,
              areas: [[22, 22, 444, 162]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--y6",
          title: "Dialog",
          subtitle: "focus",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--focus",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2,
              areas: [[22, 22, 444, 162]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "dialog--y7",
          title: "Dialog",
          subtitle: "hover",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "dialog--focus",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-focus.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.4,
              areas: [[22, 22, 444, 162]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1066",
      title: "Focus ring on links",
      branch: "user/mona/focus-ring-on-links",
      pullRequest: {
        number: 129026,
        url: "https://example.com/pull/129026"
      },
      author: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T19:55:00.000Z",
      tookMs: 40000,
      note: null,
      changes: [
        {
          id: "link--default",
          title: "Link",
          subtitle: "default",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "link--default",
              file: "src/link/link.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/link-default.png",
                width: 216,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/link-default--pad.png",
                width: 204,
                height: 65,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 7.36,
              areas: [[24, 24, 167.6, 19]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Text"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "link--inline",
          title: "Link",
          subtitle: "inline",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "link--inline",
              file: "src/link/link.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/link-inline.png",
                width: 327,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/link-inline.png",
                width: 327,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.7999999999999998,
              areas: [[22, 22, 283, 23]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          }
        },
        {
          id: "breadcrumb--default",
          title: "Breadcrumb",
          subtitle: "default",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "breadcrumb--default",
              file: "src/breadcrumb/breadcrumb.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/breadcrumb-default.png",
                width: 225,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/breadcrumb-default.png",
                width: 225,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.1999999999999997,
              areas: [[22, 22, 181, 36]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1067",
      title: "Search box in the top bar",
      branch: "user/daisy/search-box-in-the-top-bar",
      pullRequest: {
        number: 129027,
        url: "https://example.com/pull/129027"
      },
      author: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T19:55:00.000Z",
      tookMs: 40000,
      note: null,
      changes: [
        {
          id: "searchbox--default",
          title: "Search box",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "searchbox--default",
              file: "src/searchbox/searchbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/searchbox-default--r6.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/searchbox-default.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.21,
              areas: [[24, 24, 220, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "nav--default",
          title: "Nav",
          subtitle: "default",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "nav--default",
              file: "src/nav/nav.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/nav-default.png",
                width: 228,
                height: 168,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/nav-default.png",
                width: 228,
                height: 168,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.7999999999999998,
              areas: [[22, 22, 184, 124]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "searchbox--y2",
          title: "Search box",
          subtitle: "disabled",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "searchbox--default",
              file: "src/searchbox/searchbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/searchbox-default--r6.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/searchbox-default.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.21,
              areas: [[24, 24, 220, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "searchbox--y3",
          title: "Search box",
          subtitle: "with an icon",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "searchbox--default",
              file: "src/searchbox/searchbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/searchbox-default--r6.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/searchbox-default.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.21,
              areas: [[24, 24, 220, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "searchbox--y4",
          title: "Search box",
          subtitle: "long text",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "searchbox--default",
              file: "src/searchbox/searchbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/searchbox-default--r6.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/searchbox-default.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.21,
              areas: [[24, 24, 220, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "searchbox--y5",
          title: "Search box",
          subtitle: "right to left",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "searchbox--default",
              file: "src/searchbox/searchbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/searchbox-default--r6.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/searchbox-default.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.21,
              areas: [[24, 24, 220, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Input"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1068",
      title: "Smaller tooltips",
      branch: "user/kat/smaller-tooltips",
      pullRequest: {
        number: 129028,
        url: "https://example.com/pull/129028"
      },
      author: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T18:55:00.000Z",
      tookMs: 40000,
      note: null,
      changes: [
        {
          id: "tooltip--bottom",
          title: "Tooltip",
          subtitle: "bottom",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tooltip--bottom",
              file: "src/tooltip/tooltip.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tooltip-bottom.png",
                width: 135,
                height: 118,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tooltip-bottom.png",
                width: 135,
                height: 118,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.4,
              areas: [[22, 22, 91, 74]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: {
            evidence: "3 of the last 50 runs"
          },
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        },
        {
          id: "tooltip--top",
          title: "Tooltip",
          subtitle: "top",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "tooltip--top",
              file: "src/tooltip/tooltip.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tooltip-top--r6.png",
                width: 143,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tooltip-top.png",
                width: 143,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.31,
              areas: [
                [55.5, 64, 32, 32],
                [24, 26, 95, 28]
              ],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Button"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          }
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1069",
      title: "Fields in dark mode",
      branch: "user/lydia/fields-in-dark-mode",
      pullRequest: {
        number: 129029,
        url: "https://example.com/pull/129029"
      },
      author: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T17:55:00.000Z",
      tookMs: 40000,
      note: null,
      changes: [
        {
          id: "input--default",
          title: "Input",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "dark-d",
              storyId: "input--default",
              file: "src/input/input.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-default--dark-d.png",
                width: 288,
                height: 106,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/input-default--dark-d.png",
                width: 288,
                height: 106,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 0.96,
              areas: [[22, 22, 244, 62]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Input"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "select--default",
          title: "Select",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "dark-d",
              storyId: "select--default",
              file: "src/select/select.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/select-default--dark-d.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/select-default--dark-d.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 0.22,
              areas: [[22, 22, 204, 36]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Select"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "textarea--default",
          title: "Textarea",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "dark-d",
              storyId: "textarea--default",
              file: "src/textarea/textarea.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/textarea-default--dark-d.png",
                width: 288,
                height: 130,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/textarea-default--dark-d.png",
                width: 288,
                height: 130,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 0.91,
              areas: [[22, 22, 244, 86]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Textarea"
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        },
        {
          id: "field--default",
          title: "Field",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "dark-d",
              storyId: "field--default",
              file: "src/field/field.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/field-default--dark-d.png",
                width: 288,
                height: 124,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/field-default--dark-d.png",
                width: 288,
                height: 124,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 1.2000000000000002,
              areas: [[22, 22, 244, 80]],
              styles: [
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#323130",
                  part: null
                }
              ],
              verdict: null
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          }
        }
      ],
      progress: null,
      failure: null
    }
  ],
  reviewers: {
    "1050": [
      {
        person: {
          id: "ada",
          name: "Ada Kowalski",
          email: "ada@contoso.com",
          job: "Design engineer",
          group: "Design systems",
          owns: [
            "Button",
            "Compound button",
            "Menu button",
            "Split button",
            "Toggle button",
            "Card",
            "Image",
            "Persona"
          ],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      },
      {
        person: {
          id: "kat",
          name: "Kat Larsson",
          email: "kat@contoso.com",
          job: "Design engineer",
          group: "Design systems",
          owns: ["Dialog", "Drawer", "Popover", "Toast"],
          canOpenProject: true
        },
        state: "rejected",
        answeredAt: "2026-12-22T22:50:48.000Z",
        isOptional: false,
        reason: null
      },
      {
        person: {
          id: "mona",
          name: "Mona Kane",
          email: "mona@contoso.com",
          job: "Staff engineer",
          group: "Design systems",
          owns: ["Dropdown", "Switch", "Breadcrumb", "Nav", "Tabs", "Menu", "Teaching popover", "Tooltip"],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      },
      {
        person: {
          id: "daisy",
          name: "Daisy Phillips",
          email: "daisy@contoso.com",
          job: "Engineer",
          group: "Design systems",
          owns: ["Checkbox", "Combobox", "Field", "Input", "Radio group", "Search box", "Select", "Textarea"],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      },
      {
        person: {
          id: "daniela",
          name: "Daniela Mandera",
          email: "daniela.mandera@contoso.com",
          job: "Product designer",
          group: "Contoso Web",
          owns: [],
          canOpenProject: true
        },
        state: "approved",
        answeredAt: "2026-12-22T22:47:48.000Z",
        isOptional: false,
        reason: null
      },
      {
        person: {
          id: "celeste",
          name: "Celeste Burton",
          email: "celeste.burton@contoso.com",
          job: "Engineer",
          group: "Accessibility crew",
          owns: [],
          canOpenProject: true
        },
        state: "approved",
        answeredAt: "2026-12-22T22:45:48.000Z",
        isOptional: false,
        reason: null
      },
      {
        person: {
          id: "tim",
          name: "Tim Deboer",
          email: "tim.deboer@contoso.com",
          job: "Engineer",
          group: "Contoso Web",
          owns: [],
          canOpenProject: true
        },
        state: "approved",
        answeredAt: "2026-12-22T22:44:48.000Z",
        isOptional: false,
        reason: null
      },
      {
        person: {
          id: "erik",
          name: "Erik Nason",
          email: "erik.nason@contoso.com",
          job: "Engineer",
          group: "Contoso Web",
          owns: [],
          canOpenProject: true
        },
        state: "approved",
        answeredAt: "2026-12-22T22:43:48.000Z",
        isOptional: false,
        reason: null
      },
      {
        person: {
          id: "danika",
          name: "Danika Osei",
          email: "danika.osei@contoso.com",
          job: "Accessibility lead",
          group: "Accessibility crew",
          owns: [],
          canOpenProject: true
        },
        state: "approved",
        answeredAt: "2026-12-22T22:41:48.000Z",
        isOptional: false,
        reason: null
      },
      {
        person: {
          id: "johnie",
          name: "Johnie McConnell",
          email: "johnie.mcconnell@contoso.com",
          job: "Product manager",
          group: "Contoso Web",
          owns: [],
          canOpenProject: true
        },
        state: "approved",
        answeredAt: "2026-12-22T22:39:48.000Z",
        isOptional: false,
        reason: null
      },
      {
        person: {
          id: "robert",
          name: "Robert Tolbert",
          email: "robert@contoso.com",
          job: "Engineer",
          group: "Design systems",
          owns: ["Badge", "Counter badge", "Message bar", "Progress bar", "Skeleton", "Spinner", "Avatar", "Divider"],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: true,
        reason: null
      },
      {
        person: {
          id: "elvia",
          name: "Elvia Atkins",
          email: "elvia.atkins@contoso.com",
          job: "Design director",
          group: "Contoso Web",
          owns: [],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: true,
        reason: null
      },
      {
        person: {
          id: "carlos",
          name: "Carlos Slattery",
          email: "carlos.slattery@contoso.com",
          job: "Researcher",
          group: "Contoso Web",
          owns: [],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: true,
        reason: null
      },
      {
        person: {
          id: "wanda",
          name: "Wanda Howard",
          email: "wanda.howard@contoso.com",
          job: "Writer",
          group: "Contoso Web",
          owns: [],
          canOpenProject: true
        },
        state: "approved",
        answeredAt: "2026-12-22T22:42:48.000Z",
        isOptional: true,
        reason: null
      }
    ],
    "1060": [
      {
        person: {
          id: "ada",
          name: "Ada Kowalski",
          email: "ada@contoso.com",
          job: "Design engineer",
          group: "Design systems",
          owns: [
            "Button",
            "Compound button",
            "Menu button",
            "Split button",
            "Toggle button",
            "Card",
            "Image",
            "Persona"
          ],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      }
    ],
    "1061": [
      {
        person: {
          id: "ada",
          name: "Ada Kowalski",
          email: "ada@contoso.com",
          job: "Design engineer",
          group: "Design systems",
          owns: [
            "Button",
            "Compound button",
            "Menu button",
            "Split button",
            "Toggle button",
            "Card",
            "Image",
            "Persona"
          ],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      }
    ],
    "1062": [
      {
        person: {
          id: "ada",
          name: "Ada Kowalski",
          email: "ada@contoso.com",
          job: "Design engineer",
          group: "Design systems",
          owns: [
            "Button",
            "Compound button",
            "Menu button",
            "Split button",
            "Toggle button",
            "Card",
            "Image",
            "Persona"
          ],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      }
    ],
    "1063": [
      {
        person: {
          id: "ada",
          name: "Ada Kowalski",
          email: "ada@contoso.com",
          job: "Design engineer",
          group: "Design systems",
          owns: [
            "Button",
            "Compound button",
            "Menu button",
            "Split button",
            "Toggle button",
            "Card",
            "Image",
            "Persona"
          ],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      }
    ],
    "1064": [
      {
        person: {
          id: "ada",
          name: "Ada Kowalski",
          email: "ada@contoso.com",
          job: "Design engineer",
          group: "Design systems",
          owns: [
            "Button",
            "Compound button",
            "Menu button",
            "Split button",
            "Toggle button",
            "Card",
            "Image",
            "Persona"
          ],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      }
    ],
    "1065": [
      {
        person: {
          id: "ada",
          name: "Ada Kowalski",
          email: "ada@contoso.com",
          job: "Design engineer",
          group: "Design systems",
          owns: [
            "Button",
            "Compound button",
            "Menu button",
            "Split button",
            "Toggle button",
            "Card",
            "Image",
            "Persona"
          ],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      }
    ],
    "1066": [
      {
        person: {
          id: "ada",
          name: "Ada Kowalski",
          email: "ada@contoso.com",
          job: "Design engineer",
          group: "Design systems",
          owns: [
            "Button",
            "Compound button",
            "Menu button",
            "Split button",
            "Toggle button",
            "Card",
            "Image",
            "Persona"
          ],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      }
    ],
    "1067": [
      {
        person: {
          id: "ada",
          name: "Ada Kowalski",
          email: "ada@contoso.com",
          job: "Design engineer",
          group: "Design systems",
          owns: [
            "Button",
            "Compound button",
            "Menu button",
            "Split button",
            "Toggle button",
            "Card",
            "Image",
            "Persona"
          ],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      }
    ],
    "1068": [
      {
        person: {
          id: "ada",
          name: "Ada Kowalski",
          email: "ada@contoso.com",
          job: "Design engineer",
          group: "Design systems",
          owns: [
            "Button",
            "Compound button",
            "Menu button",
            "Split button",
            "Toggle button",
            "Card",
            "Image",
            "Persona"
          ],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      }
    ],
    "1069": [
      {
        person: {
          id: "ada",
          name: "Ada Kowalski",
          email: "ada@contoso.com",
          job: "Design engineer",
          group: "Design systems",
          owns: [
            "Button",
            "Compound button",
            "Menu button",
            "Split button",
            "Toggle button",
            "Card",
            "Image",
            "Persona"
          ],
          canOpenProject: true
        },
        state: "waiting",
        answeredAt: null,
        isOptional: false,
        reason: null
      }
    ]
  },
  conversations: [
    {
      runId: "1050",
      id: "b1",
      place: {
        changeId: "table--default",
        shotId: "light-d",
        x: 0.42,
        y: 0.42,
        area: null,
        part: "Rows"
      },
      messages: [
        {
          id: "b1-1",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "Rows get the calmer gray here. Can everyone who owns a page with a table have a look?",
          mentions: [],
          pictures: [],
          reactions: [
            {
              emoji: "👍",
              people: [
                {
                  id: "ada",
                  name: "Ada Kowalski",
                  email: "ada@contoso.com"
                },
                {
                  id: "kat",
                  name: "Kat Larsson",
                  email: "kat@contoso.com"
                },
                {
                  id: "mona",
                  name: "Mona Kane",
                  email: "mona@contoso.com"
                },
                {
                  id: "daisy",
                  name: "Daisy Phillips",
                  email: "daisy@contoso.com"
                },
                {
                  id: "robert",
                  name: "Robert Tolbert",
                  email: "robert@contoso.com"
                },
                {
                  id: "daniela",
                  name: "Daniela Mandera",
                  email: "daniela.mandera@contoso.com"
                },
                {
                  id: "daniel",
                  name: "Daniel Rivera",
                  email: "daniel.rivera@contoso.com"
                },
                {
                  id: "daniel",
                  name: "Daniel Rivera",
                  email: "daniel.rivera@contoso.com"
                },
                {
                  id: "danika",
                  name: "Danika Osei",
                  email: "danika.osei@contoso.com"
                },
                {
                  id: "elvia",
                  name: "Elvia Atkins",
                  email: "elvia.atkins@contoso.com"
                },
                {
                  id: "erik",
                  name: "Erik Nason",
                  email: "erik.nason@contoso.com"
                },
                {
                  id: "isaac",
                  name: "Isaac Fielder",
                  email: "isaac.fielder@contoso.com"
                },
                {
                  id: "johnie",
                  name: "Johnie McConnell",
                  email: "johnie.mcconnell@contoso.com"
                },
                {
                  id: "celeste",
                  name: "Celeste Burton",
                  email: "celeste.burton@contoso.com"
                }
              ]
            },
            {
              emoji: "👀",
              people: [
                {
                  id: "kat",
                  name: "Kat Larsson",
                  email: "kat@contoso.com"
                },
                {
                  id: "mona",
                  name: "Mona Kane",
                  email: "mona@contoso.com"
                },
                {
                  id: "daisy",
                  name: "Daisy Phillips",
                  email: "daisy@contoso.com"
                },
                {
                  id: "robert",
                  name: "Robert Tolbert",
                  email: "robert@contoso.com"
                },
                {
                  id: "daniela",
                  name: "Daniela Mandera",
                  email: "daniela.mandera@contoso.com"
                }
              ]
            },
            {
              emoji: "🎉",
              people: [
                {
                  id: "daisy",
                  name: "Daisy Phillips",
                  email: "daisy@contoso.com"
                },
                {
                  id: "robert",
                  name: "Robert Tolbert",
                  email: "robert@contoso.com"
                },
                {
                  id: "daniela",
                  name: "Daniela Mandera",
                  email: "daniela.mandera@contoso.com"
                },
                {
                  id: "daniel",
                  name: "Daniel Rivera",
                  email: "daniel.rivera@contoso.com"
                }
              ]
            },
            {
              emoji: "✅",
              people: [
                {
                  id: "daniela",
                  name: "Daniela Mandera",
                  email: "daniela.mandera@contoso.com"
                },
                {
                  id: "daniel",
                  name: "Daniel Rivera",
                  email: "daniel.rivera@contoso.com"
                },
                {
                  id: "daniel",
                  name: "Daniel Rivera",
                  email: "daniel.rivera@contoso.com"
                }
              ]
            },
            {
              emoji: "❤️",
              people: [
                {
                  id: "elvia",
                  name: "Elvia Atkins",
                  email: "elvia.atkins@contoso.com"
                },
                {
                  id: "erik",
                  name: "Erik Nason",
                  email: "erik.nason@contoso.com"
                }
              ]
            },
            {
              emoji: "🙏",
              people: [
                {
                  id: "mona",
                  name: "Mona Kane",
                  email: "mona@contoso.com"
                }
              ]
            },
            {
              emoji: "🚀",
              people: [
                {
                  id: "robert",
                  name: "Robert Tolbert",
                  email: "robert@contoso.com"
                }
              ]
            },
            {
              emoji: "💯",
              people: [
                {
                  id: "kat",
                  name: "Kat Larsson",
                  email: "kat@contoso.com"
                }
              ]
            }
          ],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-2",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T20:56:00.000Z",
          text: "Looks good on the reports page.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-3",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T20:57:00.000Z",
          text: "The lines almost vanish on my second screen.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-4",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T20:58:00.000Z",
          text: "Which screen is that?",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-5",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T20:59:00.000Z",
          text: "An older one with low contrast.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-6",
          author: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          },
          createdAt: "2026-12-22T22:00:00.000Z",
          text: "Same here on a projector.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-7",
          author: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          },
          createdAt: "2026-12-22T22:01:00.000Z",
          text: "Could we keep the old line color and only change the text?",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-8",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:02:00.000Z",
          text: "That would work. I’ll try it.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-9",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T22:03:00.000Z",
          text: "Then the header needs the same line.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-10",
          author: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          },
          createdAt: "2026-12-22T22:04:00.000Z",
          text: "And the empty table.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-11",
          author: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          },
          createdAt: "2026-12-22T22:01:48.600Z",
          text: "I checked 12 pages. Only two look off.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-12",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:09:48.660Z",
          text: "Which two?",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-13",
          author: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          },
          createdAt: "2026-12-22T22:10:48.720Z",
          text: "Billing and the audit log.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-14",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T22:15:48.780Z",
          text: "Billing uses its own table, so that one is mine.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-15",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T22:19:48.840Z",
          text: "The audit log is ours. It’s fine to change.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-16",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:28:48.900Z",
          text: "New version is up with the old lines.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-17",
          author: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          },
          createdAt: "2026-12-22T22:29:48.960Z",
          text: "Much better.",
          mentions: [],
          pictures: [],
          reactions: [
            {
              emoji: "👍",
              people: [
                {
                  id: "lydia",
                  name: "Lydia Bauer",
                  email: "lydia@contoso.com"
                },
                {
                  id: "mona",
                  name: "Mona Kane",
                  email: "mona@contoso.com"
                }
              ]
            }
          ],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-18",
          author: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          },
          createdAt: "2026-12-22T22:41:49.020Z",
          text: "Agreed, I can read it on the projector now.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b1-19",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T22:50:49.080Z",
          text: "Good on my screen too. @Ada Kowalski, is this fine for the library?",
          mentions: [
            {
              id: "ada",
              name: "Ada Kowalski",
              memberCount: null
            }
          ],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: true,
          isEmailed: false
        }
      ],
      isUnread: true,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "b2",
      place: {
        changeId: "card--elevated",
        shotId: "light-d",
        x: 0.7,
        y: 0.4,
        area: null,
        part: "Card"
      },
      messages: [
        {
          id: "b2-1",
          author: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          },
          createdAt: "2026-12-22T22:51:48.000Z",
          text: "@Ada Kowalski, the second line is lighter than in the spec. Is that on purpose?",
          mentions: [
            {
              id: "ada",
              name: "Ada Kowalski",
              memberCount: null
            }
          ],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: true,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "b3",
      place: {
        changeId: "card--elevated",
        shotId: "light-d",
        x: 0.7,
        y: 0.4,
        area: null,
        part: "Card"
      },
      messages: [
        {
          id: "b3-1",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T22:48:48.000Z",
          text: "Shadow and border together look heavy on white.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b3-2",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:48:48.060Z",
          text: "I’ll check that with the spec.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: true,
      isBlocking: true,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "b4",
      place: {
        changeId: "list--default",
        shotId: "light-d",
        x: 0.7,
        y: 0.4,
        area: null,
        part: "List"
      },
      messages: [
        {
          id: "b4-1",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T22:47:48.000Z",
          text: "Selected rows are hard to tell apart now.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: true,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "b5",
      place: {
        changeId: "tabs--vertical",
        shotId: "light-d",
        x: 0.7,
        y: 0.4,
        area: null,
        part: "Tabs"
      },
      messages: [
        {
          id: "b5-1",
          author: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          },
          createdAt: "2026-12-22T22:45:48.000Z",
          text: "Unselected tabs read as disabled to me.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: true,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "b6",
      place: {
        changeId: "persona--default",
        shotId: "light-d",
        x: 0.7,
        y: 0.4,
        area: null,
        part: "Persona"
      },
      messages: [
        {
          id: "b6-1",
          author: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          },
          createdAt: "2026-12-22T22:43:48.000Z",
          text: "Job titles are fine, times are too light.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b6-2",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:43:48.060Z",
          text: "I’ll check that with the spec.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: true,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "b7",
      place: {
        changeId: "menu--context",
        shotId: "light-d",
        x: 0.7,
        y: 0.4,
        area: null,
        part: "Menu"
      },
      messages: [
        {
          id: "b7-1",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:41:48.000Z",
          text: "Shortcut keys got lighter too. That’s intended.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "b8",
      place: {
        changeId: "button--primary",
        shotId: "light-d",
        x: 0.7,
        y: 0.4,
        area: null,
        part: "Button"
      },
      messages: [
        {
          id: "b8-1",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T22:40:48.000Z",
          text: "Outline buttons lose their edge on gray pages.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "b9",
      place: {
        changeId: "input--default",
        shotId: "light-d",
        x: 0.7,
        y: 0.4,
        area: null,
        part: "Input"
      },
      messages: [
        {
          id: "b9-1",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T22:39:48.000Z",
          text: "Placeholder and value look almost the same.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b9-2",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:39:48.060Z",
          text: "I’ll check that with the spec.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "b10",
      place: {
        changeId: "badge--danger",
        shotId: "light-d",
        x: 0.7,
        y: 0.4,
        area: null,
        part: "Badge"
      },
      messages: [
        {
          id: "b10-1",
          author: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          },
          createdAt: "2026-12-22T22:38:48.000Z",
          text: "Danger badges need the old red.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "b11",
      place: {
        changeId: "toast--success",
        shotId: "light-d",
        x: 0.7,
        y: 0.4,
        area: null,
        part: "Toast"
      },
      messages: [
        {
          id: "b11-1",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T22:38:48.000Z",
          text: "Good. The title stands out more now.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "b12",
      place: {
        changeId: "dropdown--open",
        shotId: "light-d",
        x: 0.7,
        y: 0.4,
        area: null,
        part: "Dropdown"
      },
      messages: [
        {
          id: "b12-1",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T22:37:48.000Z",
          text: "Chevron is lighter than the text. Fine by me.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "b12-2",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:37:48.060Z",
          text: "I’ll check that with the spec.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "b13",
      place: {
        changeId: "dialog--default",
        shotId: "light-d",
        x: 0.7,
        y: 0.4,
        area: null,
        part: "Dialog"
      },
      messages: [
        {
          id: "b13-1",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T22:37:48.000Z",
          text: "Body text passes contrast in all three themes.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "s1",
      place: {
        changeId: "table--default",
        shotId: "light-d",
        x: 0.1,
        y: 0.2,
        area: null,
        part: "Header"
      },
      messages: [
        {
          id: "s1-1",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T22:39:48.000Z",
          text: "Should the header keep its darker text?",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "s2",
      place: {
        changeId: "table--default",
        shotId: "light-d",
        x: 0.3,
        y: 0.2,
        area: null,
        part: "Header"
      },
      messages: [
        {
          id: "s2-1",
          author: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          },
          createdAt: "2026-12-22T22:40:48.000Z",
          text: "Author lines up with the first column now.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "s3",
      place: {
        changeId: "table--default",
        shotId: "light-d",
        x: 0.62,
        y: 0.22,
        area: null,
        part: "Header"
      },
      messages: [
        {
          id: "s3-1",
          author: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          },
          createdAt: "2026-12-22T22:42:48.000Z",
          text: "Updated could be right aligned.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "s4",
      place: {
        changeId: "table--default",
        shotId: "light-d",
        x: 0.64,
        y: 0.24,
        area: null,
        part: "Header"
      },
      messages: [
        {
          id: "s4-1",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T22:43:48.000Z",
          text: "I’d leave it on the left.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "s5",
      place: {
        changeId: "table--default",
        shotId: "light-d",
        x: 0.66,
        y: 0.2,
        area: null,
        part: "Header"
      },
      messages: [
        {
          id: "s5-1",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:44:48.000Z",
          text: "Left it is.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "s6",
      place: {
        changeId: "table--default",
        shotId: "light-d",
        x: 0.63,
        y: 0.27,
        area: null,
        part: "Header"
      },
      messages: [
        {
          id: "s6-1",
          author: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          },
          createdAt: "2026-12-22T22:45:48.000Z",
          text: "Works for me.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "s7",
      place: {
        changeId: "table--default",
        shotId: "light-d",
        x: 0.12,
        y: 0.62,
        area: null,
        part: "Rows"
      },
      messages: [
        {
          id: "s7-1",
          author: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          },
          createdAt: "2026-12-22T22:47:48.000Z",
          text: "Long names still wrap here.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: true,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "s8",
      place: {
        changeId: "table--default",
        shotId: "light-d",
        x: 0.8,
        y: 0.84,
        area: null,
        part: "Rows"
      },
      messages: [
        {
          id: "s8-1",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T22:49:48.000Z",
          text: "The last line could go.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "r0",
      place: {
        changeId: "card--elevated",
        shotId: "light-d",
        x: 0.5,
        y: 0.5,
        area: null,
        part: "Card"
      },
      messages: [
        {
          id: "r0-1",
          author: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "The second line is lighter than in the spec. Is that on purpose?",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: {
        by: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        },
        resolvedAt: "2026-12-22T22:00:00.000Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "r1",
      place: {
        changeId: "menu--context",
        shotId: "light-d",
        x: 0.5,
        y: 0.5,
        area: null,
        part: "Menu"
      },
      messages: [
        {
          id: "r1-1",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "Shortcut keys got lighter too. That’s intended.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: {
        by: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        },
        resolvedAt: "2026-12-22T22:00:00.000Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "r2",
      place: {
        changeId: "dropdown--open",
        shotId: "light-d",
        x: 0.5,
        y: 0.5,
        area: null,
        part: "Dropdown"
      },
      messages: [
        {
          id: "r2-1",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "Chevron is lighter than the text. Fine by me.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: {
        by: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        },
        resolvedAt: "2026-12-22T22:00:00.000Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "r3",
      place: {
        changeId: "tabs--vertical",
        shotId: "light-d",
        x: 0.5,
        y: 0.5,
        area: null,
        part: "Tabs"
      },
      messages: [
        {
          id: "r3-1",
          author: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "Unselected tabs read as disabled to me.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: {
        by: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        },
        resolvedAt: "2026-12-22T22:00:00.000Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "r4",
      place: {
        changeId: "badge--danger",
        shotId: "light-d",
        x: 0.5,
        y: 0.5,
        area: null,
        part: "Badge"
      },
      messages: [
        {
          id: "r4-1",
          author: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "Danger badges need the old red.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: {
        by: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        },
        resolvedAt: "2026-12-22T22:00:00.000Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "r5",
      place: {
        changeId: "card--elevated",
        shotId: "light-d",
        x: 0.5,
        y: 0.5,
        area: null,
        part: "Card"
      },
      messages: [
        {
          id: "r5-1",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "Shadow and border together look heavy on white.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: {
        by: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        },
        resolvedAt: "2026-12-22T22:00:00.000Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "r6",
      place: {
        changeId: "button--primary",
        shotId: "light-d",
        x: 0.5,
        y: 0.5,
        area: null,
        part: "Button"
      },
      messages: [
        {
          id: "r6-1",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "Outline buttons lose their edge on gray pages.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: {
        by: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        },
        resolvedAt: "2026-12-22T22:00:00.000Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "r7",
      place: {
        changeId: "dialog--default",
        shotId: "light-d",
        x: 0.5,
        y: 0.5,
        area: null,
        part: "Dialog"
      },
      messages: [
        {
          id: "r7-1",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "Body text passes contrast in all three themes.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: {
        by: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        },
        resolvedAt: "2026-12-22T22:00:00.000Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "r8",
      place: {
        changeId: "persona--default",
        shotId: "light-d",
        x: 0.5,
        y: 0.5,
        area: null,
        part: "Persona"
      },
      messages: [
        {
          id: "r8-1",
          author: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "Job titles are fine, times are too light.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: {
        by: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        },
        resolvedAt: "2026-12-22T22:00:00.000Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "r9",
      place: {
        changeId: "toast--success",
        shotId: "light-d",
        x: 0.5,
        y: 0.5,
        area: null,
        part: "Toast"
      },
      messages: [
        {
          id: "r9-1",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "Good. The title stands out more now.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: {
        by: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        },
        resolvedAt: "2026-12-22T22:00:00.000Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "r10",
      place: {
        changeId: "list--default",
        shotId: "light-d",
        x: 0.5,
        y: 0.5,
        area: null,
        part: "List"
      },
      messages: [
        {
          id: "r10-1",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "Selected rows are hard to tell apart now.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: {
        by: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        },
        resolvedAt: "2026-12-22T22:00:00.000Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1050",
      id: "r11",
      place: {
        changeId: "input--default",
        shotId: "light-d",
        x: 0.5,
        y: 0.5,
        area: null,
        part: "Input"
      },
      messages: [
        {
          id: "r11-1",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T20:55:00.000Z",
          text: "Placeholder and value look almost the same.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        }
      ],
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: {
        by: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        },
        resolvedAt: "2026-12-22T22:00:00.000Z"
      },
      verdict: null,
      oldPicture: null
    }
  ],
  notices: [
    {
      id: "x1",
      kind: "mention",
      by: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      createdAt: "2026-12-22T22:51:48.000Z",
      isUnread: true,
      runId: "1050",
      conversationId: "b2"
    },
    {
      id: "x2",
      kind: "mention",
      by: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      createdAt: "2026-12-22T22:50:48.000Z",
      isUnread: true,
      runId: "1050",
      conversationId: "b1"
    },
    {
      id: "x3",
      kind: "reply",
      by: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      createdAt: "2026-12-22T22:48:48.000Z",
      isUnread: true,
      runId: "1050",
      conversationId: "b3"
    },
    {
      id: "x4",
      kind: "reply",
      by: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      createdAt: "2026-12-22T22:45:48.000Z",
      isUnread: true,
      runId: "1050",
      conversationId: "b5"
    },
    {
      id: "x5",
      kind: "reply",
      by: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      createdAt: "2026-12-22T22:43:48.000Z",
      isUnread: true,
      runId: "1050",
      conversationId: "b6"
    },
    {
      id: "x6",
      kind: "reply",
      by: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      createdAt: "2026-12-22T22:41:48.000Z",
      isUnread: true,
      runId: "1050",
      conversationId: "b7"
    },
    {
      id: "x7",
      kind: "reply",
      by: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      createdAt: "2026-12-22T22:40:48.000Z",
      isUnread: true,
      runId: "1050",
      conversationId: "b8"
    },
    {
      id: "x8",
      kind: "reply",
      by: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      createdAt: "2026-12-22T22:39:48.000Z",
      isUnread: true,
      runId: "1050",
      conversationId: "b9"
    },
    {
      id: "x9",
      kind: "reply",
      by: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      createdAt: "2026-12-22T22:38:48.000Z",
      isUnread: true,
      runId: "1050",
      conversationId: "b10"
    },
    {
      id: "x10",
      kind: "reply",
      by: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      createdAt: "2026-12-22T22:38:48.000Z",
      isUnread: true,
      runId: "1050",
      conversationId: "b11"
    },
    {
      id: "x11",
      kind: "reply",
      by: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      createdAt: "2026-12-22T22:37:48.000Z",
      isUnread: true,
      runId: "1050",
      conversationId: "b12"
    },
    {
      id: "x12",
      kind: "reply",
      by: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      createdAt: "2026-12-22T22:37:48.000Z",
      isUnread: true,
      runId: "1050",
      conversationId: "b13"
    },
    {
      id: "x20",
      kind: "mention",
      by: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      createdAt: "2026-12-22T22:55:48.000Z",
      isUnread: true,
      runId: "1042",
      conversationId: "t1"
    },
    {
      id: "x21",
      kind: "reply",
      by: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      createdAt: "2026-12-22T22:53:48.000Z",
      isUnread: true,
      runId: "1042",
      conversationId: "t2"
    },
    {
      id: "x22",
      kind: "review",
      by: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      createdAt: "2026-12-22T22:45:48.000Z",
      isUnread: false,
      runId: "1042",
      conversationId: null
    },
    {
      id: "x23",
      kind: "mention",
      by: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      createdAt: "2026-12-22T22:54:48.000Z",
      isUnread: true,
      runId: "1043",
      conversationId: "t9"
    },
    {
      id: "x24",
      kind: "review",
      by: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      createdAt: "2026-12-22T21:55:00.000Z",
      isUnread: true,
      runId: "1041",
      conversationId: null
    },
    {
      id: "x25",
      kind: "review",
      by: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      createdAt: "2026-12-21T21:00:00.000Z",
      isUnread: false,
      runId: "1039",
      conversationId: null
    },
    {
      id: "x26",
      kind: "resolved",
      by: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      createdAt: "2026-12-21T21:00:00.000Z",
      isUnread: false,
      runId: "1038",
      conversationId: "t7"
    }
  ]
}

export default crowd
