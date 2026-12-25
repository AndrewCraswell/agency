import type { DemoProject } from "./fixtures.ts"

const data: DemoProject = {
  now: "2026-12-22T23:00:00.000Z",
  project: {
    name: "Contoso design system",
    me: {
      id: "ada",
      name: "Ada Kowalski",
      email: "ada@contoso.com"
    },
    storyCount: 318,
    screenshotCount: 1468,
    componentCount: 46,
    modes: [
      {
        id: "light-d",
        theme: "Light",
        width: 1280,
        height: 800,
        storyCount: 318,
        picture: {
          url: "/pictures/table-default.png",
          width: 428,
          height: 183,
          scale: 2,
          background: "#ffffff"
        }
      },
      {
        id: "dark-d",
        theme: "Dark",
        width: 1280,
        height: 800,
        storyCount: 304,
        picture: {
          url: "/pictures/table-default--dark-d.png",
          width: 428,
          height: 183,
          scale: 2,
          background: "#292929"
        }
      },
      {
        id: "light-m",
        theme: "Light",
        width: 390,
        height: 844,
        storyCount: 287,
        picture: {
          url: "/pictures/table-default--light-m.png",
          width: 390,
          height: 183,
          scale: 2,
          background: "#ffffff"
        }
      },
      {
        id: "dark-m",
        theme: "Dark",
        width: 390,
        height: 844,
        storyCount: 236,
        picture: {
          url: "/pictures/table-default--dark-m.png",
          width: 390,
          height: 183,
          scale: 2,
          background: "#292929"
        }
      },
      {
        id: "light-t",
        theme: "Light",
        width: 820,
        height: 1180,
        storyCount: 181,
        picture: {
          url: "/pictures/table-default--light-t.png",
          width: 428,
          height: 183,
          scale: 2,
          background: "#ffffff"
        }
      },
      {
        id: "light-x",
        theme: "Light",
        width: 1920,
        height: 1080,
        storyCount: 118,
        picture: {
          url: "/pictures/table-default--light-x.png",
          width: 428,
          height: 183,
          scale: 2,
          background: "#ffffff"
        }
      },
      {
        id: "hc-d",
        theme: "High contrast",
        width: 1280,
        height: 800,
        storyCount: 24,
        picture: {
          url: "/pictures/table-default--hc-d.png",
          width: 428,
          height: 183,
          scale: 2,
          background: "#000000"
        }
      }
    ],
    folder: "C:\\src\\web-ui",
    configFile: "refracto.config.ts",
    mainRunId: "1040",
    storybook: {
      state: "ready",
      url: "https://example.com/storybook"
    },
    settings: {
      ignoreBelowPercent: 0.1,
      flakyAfterRuns: 3,
      blocksNewIssues: true
    }
  },
  flakyEvidence: {
    "toast--success": "5 of the last 50 runs",
    "tooltip--bottom": "3 of the last 50 runs",
    "spinner--default": "2 of the last 50 runs"
  },
  runs: [
    {
      id: "1044",
      title: "Update icon package",
      branch: "main",
      pullRequest: null,
      author: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      outcome: "capturing",
      startedAt: "2026-12-22T22:59:42.000Z",
      tookMs: null,
      note: null,
      changes: [],
      progress: {
        done: 212,
        total: 318,
        secondsLeft: 15,
        pictures: [
          {
            id: "Combobox",
            kind: "Inputs",
            picture: {
              url: "/pictures/combobox-default.png",
              width: 298,
              height: 80,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Dropdown",
            kind: "Inputs",
            picture: {
              url: "/pictures/dropdown-open.png",
              width: 298,
              height: 224,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Field",
            kind: "Inputs",
            picture: {
              url: "/pictures/field-default.png",
              width: 288,
              height: 124,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Input",
            kind: "Inputs",
            picture: {
              url: "/pictures/input-default.png",
              width: 288,
              height: 106,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Radio group",
            kind: "Inputs",
            picture: {
              url: "/pictures/radio-default.png",
              width: 211,
              height: 80,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Rating",
            kind: "Inputs",
            picture: {
              url: "/pictures/rating-default.png",
              width: 188,
              height: 76,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Search box",
            kind: "Inputs",
            picture: {
              url: "/pictures/searchbox-default.png",
              width: 268,
              height: 80,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Select",
            kind: "Inputs",
            picture: {
              url: "/pictures/select-default.png",
              width: 248,
              height: 80,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Slider",
            kind: "Inputs",
            picture: {
              url: "/pictures/slider-default.png",
              width: 248,
              height: 80,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Switch",
            kind: "Inputs",
            picture: {
              url: "/pictures/switch-checked.png",
              width: 178,
              height: 84,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Textarea",
            kind: "Inputs",
            picture: {
              url: "/pictures/textarea-default.png",
              width: 288,
              height: 130,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Accordion",
            kind: "Navigation",
            picture: {
              url: "/pictures/accordion-open.png",
              width: 328,
              height: 156,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Breadcrumb",
            kind: "Navigation",
            picture: {
              url: "/pictures/breadcrumb-default.png",
              width: 225,
              height: 80,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Carousel",
            kind: "Navigation",
            picture: {
              url: "/pictures/carousel-default.png",
              width: 416,
              height: 138,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Link",
            kind: "Navigation",
            picture: {
              url: "/pictures/link-default.png",
              width: 216,
              height: 67,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Nav",
            kind: "Navigation",
            picture: {
              url: "/pictures/nav-default.png",
              width: 228,
              height: 168,
              scale: 2,
              background: "#ffffff"
            }
          },
          {
            id: "Tabs",
            kind: "Navigation",
            picture: null
          },
          {
            id: "Dialog",
            kind: "Overlays",
            picture: null
          },
          {
            id: "Drawer",
            kind: "Overlays",
            picture: null
          },
          {
            id: "Menu",
            kind: "Overlays",
            picture: null
          },
          {
            id: "Popover",
            kind: "Overlays",
            picture: null
          },
          {
            id: "Teaching popover",
            kind: "Overlays",
            picture: null
          },
          {
            id: "Toast",
            kind: "Overlays",
            picture: null
          },
          {
            id: "Tooltip",
            kind: "Overlays",
            picture: null
          }
        ]
      },
      failure: null
    },
    {
      id: "1043",
      title: "Darker body text",
      branch: "user/daisy/body-text",
      pullRequest: {
        number: 128991,
        url: "https://example.com/pull/128991"
      },
      author: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T22:53:48.000Z",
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
              compared: {
                after: {
                  url: "/pictures/card-elevated--compared.png",
                  width: 308,
                  height: 218,
                  scale: 2,
                  background: "#ffffff",
                  ignored: [[85, 167, 52, 16]]
                },
                before: {
                  url: "/pictures/card-elevated--color--compared.png",
                  width: 308,
                  height: 218,
                  scale: 2,
                  background: "#ffffff",
                  ignored: [[85, 167, 52, 16]]
                }
              },
              isChanged: true,
              percent: 0.73,
              areas: [
                [36, 150, 87, 13],
                [36, 169, 46, 13]
              ],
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
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1042",
      title: "Refresh dialog and buttons",
      branch: "user/lydia/dialog-buttons",
      pullRequest: {
        number: 128983,
        url: "https://example.com/pull/128983"
      },
      author: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T22:45:48.000Z",
      tookMs: 42000,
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
                url: "/pictures/dialog-default-base.png",
                width: 488,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.43,
              areas: [
                [229, 137, 77.5, 31.5],
                [321.5, 137, 117, 31.5]
              ],
              styles: [
                {
                  property: "Text",
                  from: "Submit",
                  to: "Submit form",
                  part: "Button"
                },
                {
                  property: "Fill color",
                  from: "#FFFFFF",
                  to: "#0F6CBD",
                  part: "Button"
                },
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#FFFFFF",
                  part: "Button"
                },
                {
                  property: "Border color",
                  from: "#D1D1D1",
                  to: "none",
                  part: "Button"
                },
                {
                  property: "Width",
                  from: "200px",
                  to: "210px",
                  part: "Actions"
                }
              ],
              verdict: null
            },
            {
              id: "dark-d",
              storyId: "dialog--default",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dialog-default--dark-d.png",
                width: 488,
                height: 218,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/dialog-default-base--dark-d.png",
                width: 488,
                height: 218,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 3.57,
              areas: [
                [229, 137, 78, 31.5],
                [321.5, 137, 117, 31.5]
              ],
              styles: [
                {
                  property: "Text",
                  from: "Submit",
                  to: "Submit form",
                  part: "Button"
                },
                {
                  property: "Fill color",
                  from: "#292929",
                  to: "#115EA3",
                  part: "Button"
                },
                {
                  property: "Border color",
                  from: "#666666",
                  to: "none",
                  part: "Button"
                },
                {
                  property: "Width",
                  from: "200px",
                  to: "210px",
                  part: "Actions"
                }
              ],
              verdict: null
            },
            {
              id: "light-m",
              storyId: "dialog--default",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/dialog-default--light-m.png",
                width: 390,
                height: 266,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-default-base--light-m.png",
                width: 390,
                height: 266,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 8.88,
              areas: [[49, 185, 292, 32]],
              styles: [
                {
                  property: "Text",
                  from: "Submit",
                  to: "Submit form",
                  part: "Button"
                },
                {
                  property: "Fill color",
                  from: "#FFFFFF",
                  to: "#0F6CBD",
                  part: "Button"
                },
                {
                  property: "Text color",
                  from: "#242424",
                  to: "#FFFFFF",
                  part: "Button"
                },
                {
                  property: "Border color",
                  from: "#D1D1D1",
                  to: "none",
                  part: "Button"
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
                url: "/pictures/button-form--before.png",
                width: 405,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.67,
              areas: [
                [48, 46, 32, 32],
                [164, 44, 73.2, 36],
                [265.2, 46, 96, 32]
              ],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Button"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Side padding",
                  from: "10px",
                  to: "12px",
                  part: "Button"
                },
                {
                  property: "Width",
                  from: "124.8px",
                  to: "129.2px",
                  part: null
                }
              ],
              verdict: null
            },
            {
              id: "dark-d",
              storyId: "button--form",
              file: "src/button/button.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-form--dark-d.png",
                width: 410,
                height: 124,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/button-form--before--dark-d.png",
                width: 405,
                height: 124,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 1.68,
              areas: [
                [48, 46, 32, 32],
                [164, 44, 73.2, 36],
                [265.2, 46, 96, 32]
              ],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Button"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Side padding",
                  from: "10px",
                  to: "12px",
                  part: "Button"
                },
                {
                  property: "Width",
                  from: "124.8px",
                  to: "129.2px",
                  part: null
                }
              ],
              verdict: null
            },
            {
              id: "light-m",
              storyId: "button--form",
              file: "src/button/button.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/button-form--light-m.png",
                width: 328,
                height: 144,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-form--before--light-m.png",
                width: 328,
                height: 144,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.56,
              areas: [
                [48, 56, 32, 32],
                [164, 44, 50, 56],
                [242, 56, 86, 32]
              ],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Button"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Side padding",
                  from: "10px",
                  to: "12px",
                  part: "Button"
                },
                {
                  property: "Width",
                  from: "103.3px",
                  to: "106px",
                  part: null
                }
              ],
              verdict: null
            },
            {
              id: "hc-d",
              storyId: "button--form",
              file: "src/button/button.stories.tsx",
              modeId: "hc-d",
              label: "High contrast, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-form--hc-d.png",
                width: 410,
                height: 124,
                scale: 2,
                background: "#000000"
              },
              before: {
                url: "/pictures/button-form--before--hc-d.png",
                width: 405,
                height: 124,
                scale: 2,
                background: "#000000"
              },
              isChanged: true,
              percent: 1.75,
              areas: [
                [48, 46, 32, 32],
                [164, 44, 73.2, 36],
                [265.2, 46, 96, 32]
              ],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Button"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Side padding",
                  from: "10px",
                  to: "12px",
                  part: "Button"
                },
                {
                  property: "Width",
                  from: "124.8px",
                  to: "129.2px",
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
                "light-d": [[48, 46, 32, 32]],
                "dark-d": [[48, 46, 32, 32]],
                "light-m": [[48, 56, 32, 32]],
                "hc-d": [[48, 46, 32, 32]]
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
                "light-d": [[108, 44, 129.1875, 36]],
                "dark-d": [[108, 44, 129.1875, 36]],
                "light-m": [[108, 44, 105.96875, 56]],
                "hc-d": [[108, 44, 129.1875, 36]]
              }
            },
            {
              id: "target-size input.fui-Switch__input",
              number: 3,
              title: "Too small to tap",
              rule: "target-size",
              level: "Serious",
              element: "input.fui-Switch__input",
              standard: {
                criterion: "2.5.8",
                level: "AA"
              },
              helpUrl: "https://dequeuniversity.com/rules/axe/4.12/target-size",
              advice: "The switch is 20px high and needs 24px.",
              isNew: true,
              ignoreReason: "Only used in Storybook",
              canAccept: true,
              boxes: {
                "light-d": [[108, 44, 129.1875, 36]],
                "dark-d": [[108, 44, 129.1875, 36]],
                "light-m": [[108, 44, 105.96875, 56]],
                "hc-d": [[108, 44, 129.1875, 36]]
              }
            },
            {
              id: "color-contrast button.fui-Button",
              number: 4,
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
                "light-d": [[265.1875, 46, 96, 32]],
                "dark-d": [[265.1875, 46, 96, 32]],
                "light-m": [[241.96875, 56, 96, 32]],
                "hc-d": [[265.1875, 46, 96, 32]]
              }
            },
            {
              id: "region form",
              number: 5,
              title: "Content is outside every area",
              rule: "region",
              level: "Moderate",
              element: "form",
              standard: {
                criterion: null,
                level: null
              },
              helpUrl: "https://dequeuniversity.com/rules/axe/4.12/region",
              advice: "Put the form inside a main area.",
              isNew: false,
              canAccept: true,
              boxes: {
                "light-d": [[265.1875, 46, 96, 32]],
                "dark-d": [[265.1875, 46, 96, 32]],
                "light-m": [[241.96875, 56, 96, 32]],
                "hc-d": [[265.1875, 46, 96, 32]]
              }
            },
            {
              id: "page-has-heading-one html",
              number: 6,
              title: "No main heading",
              rule: "page-has-heading-one",
              level: "Moderate",
              element: "html",
              standard: {
                criterion: null,
                level: null
              },
              helpUrl: "https://dequeuniversity.com/rules/axe/4.12/page-has-heading-one",
              advice: "Add a level 1 heading.",
              isNew: false,
              canAccept: true,
              boxes: {
                "light-d": [],
                "dark-d": [],
                "light-m": [],
                "hc-d": []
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
                url: "/pictures/input-error--r2pad.png",
                width: 308,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.36,
              areas: [[24, 24, 260, 58]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Input"
                },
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
              verdict: null
            },
            {
              id: "dark-d",
              storyId: "input--error",
              file: "src/input/input.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/input-error--dark-d.png",
                width: 308,
                height: 124,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/input-error--r2pad--dark-d.png",
                width: 308,
                height: 124,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 2.42,
              areas: [[24, 24, 260, 58]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Input"
                },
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
              verdict: null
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
                "light-d": [],
                "dark-d": []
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
                url: "/pictures/button-primary--before.png",
                width: 145,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 6.43,
              areas: [[24, 24, 106, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Button"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Button"
                },
                {
                  property: "Side padding",
                  from: "10px",
                  to: "12px",
                  part: "Button"
                },
                {
                  property: "Width",
                  from: "96.3px",
                  to: "106px",
                  part: "Button"
                }
              ],
              verdict: null
            },
            {
              id: "dark-d",
              storyId: "button--primary",
              file: "src/button/button.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-primary--dark-d.png",
                width: 154,
                height: 80,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/button-primary--before--dark-d.png",
                width: 145,
                height: 80,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 6.44,
              areas: [[24, 24, 106, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Button"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Button"
                },
                {
                  property: "Side padding",
                  from: "10px",
                  to: "12px",
                  part: "Button"
                },
                {
                  property: "Width",
                  from: "96.3px",
                  to: "106px",
                  part: "Button"
                }
              ],
              verdict: null
            },
            {
              id: "hc-d",
              storyId: "button--primary",
              file: "src/button/button.stories.tsx",
              modeId: "hc-d",
              label: "High contrast, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/button-primary--hc-d.png",
                width: 154,
                height: 80,
                scale: 2,
                background: "#000000"
              },
              before: {
                url: "/pictures/button-primary--before--hc-d.png",
                width: 145,
                height: 80,
                scale: 2,
                background: "#000000"
              },
              isChanged: true,
              percent: 6.49,
              areas: [[24, 24, 106, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Button"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Button"
                },
                {
                  property: "Side padding",
                  from: "10px",
                  to: "12px",
                  part: "Button"
                },
                {
                  property: "Width",
                  from: "96.3px",
                  to: "106px",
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
          status: "new",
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
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
              verdict: null
            },
            {
              id: "dark-d",
              storyId: "card--elevated",
              file: "src/card/card.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/card-elevated--dark-d.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#292929"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
              verdict: null
            },
            {
              id: "light-t",
              storyId: "card--elevated",
              file: "src/card/card.stories.tsx",
              modeId: "light-t",
              label: "Light, 820 × 1180",
              example: null,
              after: {
                url: "/pictures/card-elevated--light-t.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
              verdict: null
            },
            {
              id: "light-m",
              storyId: "card--elevated",
              file: "src/card/card.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/card-elevated--light-m.png",
                width: 308,
                height: 218,
                scale: 2,
                background: "#ffffff"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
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
                url: "/pictures/dropdown-open--r2pad.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.11,
              areas: [[24, 24, 250, 176]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Dropdown"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Dropdown"
                }
              ],
              verdict: null
            },
            {
              id: "dark-d",
              storyId: "dropdown--open",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/dropdown-open--dark-d.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/dropdown-open--r2pad--dark-d.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 2.21,
              areas: [[24, 24, 250, 176]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Dropdown"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Dropdown"
                }
              ],
              verdict: null
            },
            {
              id: "light-m",
              storyId: "dropdown--open",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/dropdown-open--light-m.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dropdown-open--r2pad--light-m.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.11,
              areas: [[24, 24, 250, 176]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Dropdown"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Dropdown"
                }
              ],
              verdict: null
            },
            {
              id: "dark-m",
              storyId: "dropdown--open",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "dark-m",
              label: "Dark, 390 × 844",
              example: null,
              after: {
                url: "/pictures/dropdown-open--dark-m.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/dropdown-open--r2pad--dark-m.png",
                width: 298,
                height: 224,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 2.21,
              areas: [[24, 24, 250, 176]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Dropdown"
                },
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
          test: {
            hasFailed: false,
            message: null,
            details: {
              durationMs: 351,
              renderMs: 14,
              steps: [
                {
                  label: "Click “Choose a team”",
                  status: "passed",
                  durationMs: 38,
                  depth: 0
                },
                {
                  label: "Expect “Design” to be visible",
                  status: "passed",
                  durationMs: 206,
                  depth: 0
                },
                {
                  label: "Press Escape",
                  status: "passed",
                  durationMs: 21,
                  depth: 0
                },
                {
                  label: "Expect the list to be closed",
                  status: "passed",
                  durationMs: 72,
                  depth: 0
                }
              ],
              leftOutCount: 0,
              failure: null
            }
          },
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
              verdict: null
            },
            {
              id: "light-t",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-t",
              label: "Light, 820 × 1180",
              example: null,
              after: {
                url: "/pictures/tabs-vertical--light-t.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tabs-vertical--pad--light-t.png",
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
              verdict: null
            },
            {
              id: "light-m",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/tabs-vertical--light-m.png",
                width: 208,
                height: 176,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tabs-vertical--pad--light-m.png",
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
          id: "checkbox--checked",
          title: "Checkbox",
          subtitle: "checked",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "checkbox--checked",
              file: "src/checkbox/checkbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/checkbox-checked.png",
                width: 194,
                height: 112,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/checkbox-checked--pad.png",
                width: 187,
                height: 112,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 4.69,
              areas: [[56, 22, 113.2, 68]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Width",
                  from: "138px",
                  to: "145.2px",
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
        },
        {
          id: "menu--nested",
          title: "Menu",
          subtitle: "nested",
          kind: "Overlays",
          status: "new",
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
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
              verdict: null
            },
            {
              id: "dark-d",
              storyId: "menu--nested",
              file: "src/menu/menu.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-nested--dark-d.png",
                width: 319,
                height: 253,
                scale: 2,
                background: "#292929"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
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
          id: "switch--checked",
          title: "Switch",
          subtitle: "checked",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "switch--checked",
              file: "src/switch/switch.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/switch-checked.png",
                width: 178,
                height: 84,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/switch-checked.png",
                width: 178,
                height: 84,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: false,
              percent: 0,
              areas: [],
              styles: [],
              verdict: null
            },
            {
              id: "dark-d",
              storyId: "switch--checked",
              file: "src/switch/switch.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/switch-checked--dark-d.png",
                width: 178,
                height: 84,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/switch-checked--pad--dark-d.png",
                width: 173,
                height: 84,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 2.34,
              areas: [[80, 24, 73.2, 36]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Width",
                  from: "124.8px",
                  to: "129.2px",
                  part: "Switch"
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
                url: "/pictures/toast-success--before.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.25,
              areas: [[24, 24, 292, 72]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Toast"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: null
                },
                {
                  property: "Width",
                  from: "198.4px",
                  to: "196px",
                  part: "Title"
                },
                {
                  property: "Height",
                  from: "17px",
                  to: "19px",
                  part: "Link"
                }
              ],
              verdict: null
            },
            {
              id: "dark-d",
              storyId: "toast--success",
              file: "src/toast/toast.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/toast-success--dark-d.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/toast-success--dark-d.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#292929"
              },
              isChanged: false,
              percent: 0,
              areas: [],
              styles: [],
              verdict: null
            },
            {
              id: "light-m",
              storyId: "toast--success",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/toast-success--light-m.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-success--light-m.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: false,
              percent: 0,
              areas: [],
              styles: [],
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
                url: "/pictures/tooltip-bottom--r2.png",
                width: 135,
                height: 118,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.19,
              areas: [
                [51.5, 24, 32, 32],
                [24, 66, 86.6, 28]
              ],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Button"
                }
              ],
              verdict: null
            },
            {
              id: "dark-d",
              storyId: "tooltip--bottom",
              file: "src/tooltip/tooltip.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tooltip-bottom--dark-d.png",
                width: 135,
                height: 118,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/tooltip-bottom--dark-d.png",
                width: 135,
                height: 118,
                scale: 2,
                background: "#292929"
              },
              isChanged: false,
              percent: 0,
              areas: [],
              styles: [],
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
                url: "/pictures/breadcrumb-default--pad.png",
                width: 218,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.55,
              areas: [
                [24, 24, 40.9, 32],
                [80.9, 24, 56.6, 32],
                [153.5, 24, 47.2, 32]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Button"
                },
                {
                  property: "Width",
                  from: "169.4px",
                  to: "176.8px",
                  part: "Breadcrumb"
                }
              ],
              verdict: "approved"
            },
            {
              id: "light-m",
              storyId: "breadcrumb--default",
              file: "src/breadcrumb/breadcrumb.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/breadcrumb-default--light-m.png",
                width: 225,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/breadcrumb-default--pad--light-m.png",
                width: 218,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.55,
              areas: [
                [24, 24, 40.9, 32],
                [80.9, 24, 56.6, 32],
                [153.5, 24, 47.2, 32]
              ],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Button"
                },
                {
                  property: "Width",
                  from: "169.4px",
                  to: "176.8px",
                  part: "Breadcrumb"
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
          id: "radio--default",
          title: "Radio group",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "radio--default",
              file: "src/radio/radio.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/radio-default.png",
                width: 211,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/radio-default--pad.png",
                width: 206,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.44,
              areas: [
                [56, 22, 56.3, 36],
                [144.3, 22, 42.5, 36]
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
                  from: "157.5px",
                  to: "162.8px",
                  part: "Radio group"
                }
              ],
              verdict: "approved"
            },
            {
              id: "dark-d",
              storyId: "radio--default",
              file: "src/radio/radio.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/radio-default--dark-d.png",
                width: 211,
                height: 80,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/radio-default--pad--dark-d.png",
                width: 206,
                height: 80,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 3.43,
              areas: [
                [56, 22, 56.3, 36],
                [144.3, 22, 42.5, 36]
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
                  from: "157.5px",
                  to: "162.8px",
                  part: "Radio group"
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
                url: "/pictures/avatargroup-stacked--pad.png",
                width: 192,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.87,
              areas: [[24, 24, 144, 32]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Avatar"
                }
              ],
              verdict: "approved"
            },
            {
              id: "dark-d",
              storyId: "avatargroup--stacked",
              file: "src/avatargroup/avatargroup.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/avatargroup-stacked--dark-d.png",
                width: 192,
                height: 80,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/avatargroup-stacked--pad--dark-d.png",
                width: 192,
                height: 80,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 2.81,
              areas: [[24, 24, 144, 32]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Avatar"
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
          id: "field--default",
          title: "Field",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "field--default",
              file: "src/field/field.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/field-default.png",
                width: 288,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/field-default--r2pad.png",
                width: 288,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.21,
              areas: [[24, 24, 240, 58]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Input"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Width",
                  from: "77px",
                  to: "82.9px",
                  part: "Label"
                }
              ],
              verdict: "approved"
            },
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
                url: "/pictures/field-default--r2pad--dark-d.png",
                width: 288,
                height: 124,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 2.37,
              areas: [[24, 24, 240, 58]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Input"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Width",
                  from: "77px",
                  to: "82.9px",
                  part: "Label"
                }
              ],
              verdict: "approved"
            },
            {
              id: "light-m",
              storyId: "field--default",
              file: "src/field/field.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/field-default--light-m.png",
                width: 288,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/field-default--r2pad--light-m.png",
                width: 288,
                height: 124,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.21,
              areas: [[24, 24, 240, 58]],
              styles: [
                {
                  property: "Corner radius",
                  from: "2px",
                  to: "4px",
                  part: "Input"
                },
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Width",
                  from: "77px",
                  to: "82.9px",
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
                url: "/pictures/accordion-open--pad.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.88,
              areas: [[24, 24, 280, 108]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Accordion header"
                }
              ],
              verdict: "approved"
            },
            {
              id: "light-t",
              storyId: "accordion--open",
              file: "src/accordion/accordion.stories.tsx",
              modeId: "light-t",
              label: "Light, 820 × 1180",
              example: null,
              after: {
                url: "/pictures/accordion-open--light-t.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/accordion-open--pad--light-t.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.88,
              areas: [[24, 24, 280, 108]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Accordion header"
                }
              ],
              verdict: "approved"
            },
            {
              id: "light-m",
              storyId: "accordion--open",
              file: "src/accordion/accordion.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/accordion-open--light-m.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/accordion-open--pad--light-m.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.88,
              areas: [[24, 24, 280, 108]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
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
          id: "table--default",
          title: "Table",
          subtitle: "default",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "light-x",
              storyId: "table--default",
              file: "src/table/table.stories.tsx",
              modeId: "light-x",
              label: "Light, 1920 × 1080",
              example: null,
              after: {
                url: "/pictures/table-default--light-x.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-default--pad--light-x.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 4.84,
              areas: [[24, 24, 380, 134.5]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Header cell"
                }
              ],
              verdict: "approved"
            },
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
                url: "/pictures/table-default--pad.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 4.84,
              areas: [[24, 24, 380, 134.5]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Header cell"
                }
              ],
              verdict: "approved"
            },
            {
              id: "dark-d",
              storyId: "table--default",
              file: "src/table/table.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-default--dark-d.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/table-default--pad--dark-d.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 4.95,
              areas: [[24, 24, 380, 134.5]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Header cell"
                }
              ],
              verdict: "approved"
            },
            {
              id: "light-t",
              storyId: "table--default",
              file: "src/table/table.stories.tsx",
              modeId: "light-t",
              label: "Light, 820 × 1180",
              example: null,
              after: {
                url: "/pictures/table-default--light-t.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-default--pad--light-t.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 4.84,
              areas: [[24, 24, 380, 134.5]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Header cell"
                }
              ],
              verdict: "approved"
            },
            {
              id: "light-m",
              storyId: "table--default",
              file: "src/table/table.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/table-default--light-m.png",
                width: 390,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/table-default--pad--light-m.png",
                width: 390,
                height: 183,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 5.26,
              areas: [[24, 24, 342, 134.5]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Header cell"
                }
              ],
              verdict: "approved"
            },
            {
              id: "dark-m",
              storyId: "table--default",
              file: "src/table/table.stories.tsx",
              modeId: "dark-m",
              label: "Dark, 390 × 844",
              example: null,
              after: {
                url: "/pictures/table-default--dark-m.png",
                width: 390,
                height: 183,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/table-default--pad--dark-m.png",
                width: 390,
                height: 183,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 5.49,
              areas: [[24, 24, 342, 134.5]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Header cell"
                }
              ],
              verdict: "approved"
            },
            {
              id: "hc-d",
              storyId: "table--default",
              file: "src/table/table.stories.tsx",
              modeId: "hc-d",
              label: "High contrast, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/table-default--hc-d.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#000000"
              },
              before: {
                url: "/pictures/table-default--pad--hc-d.png",
                width: 428,
                height: 183,
                scale: 2,
                background: "#000000"
              },
              isChanged: true,
              percent: 4.99,
              areas: [[24, 24, 380, 134.5]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Header cell"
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
      id: "1041",
      title: "Keep focus inside overlays",
      branch: "user/mona/overlay-focus",
      pullRequest: {
        number: 128971,
        url: "https://example.com/pull/128971"
      },
      author: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-22T21:55:00.000Z",
      tookMs: 39000,
      note: null,
      changes: [
        {
          id: "dialog--focus",
          title: "Dialog",
          subtitle: "focus on open",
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
                url: "/pictures/dialog-confirm.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.55,
              areas: [[343, 125, 96, 32]],
              styles: [
                {
                  property: "Focus outline",
                  from: "None",
                  to: "2px",
                  part: "Button"
                }
              ],
              verdict: null
            },
            {
              id: "light-m",
              storyId: "dialog--focus",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/dialog-focus--light-m.png",
                width: 390,
                height: 266,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-confirm--light-m.png",
                width: 390,
                height: 266,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.29,
              areas: [[49, 185, 292, 32]],
              styles: [
                {
                  property: "Focus outline",
                  from: "None",
                  to: "2px",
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
          id: "popover--focus",
          title: "Popover",
          subtitle: "focus on open",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "popover--focus",
              file: "src/popover/popover.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/popover-focus.png",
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
              percent: 2.8,
              areas: [[24, 64, 202.3, 78]],
              styles: [
                {
                  property: "Focus outline",
                  from: "None",
                  to: "2px",
                  part: "Popover surface"
                }
              ],
              verdict: null
            },
            {
              id: "dark-d",
              storyId: "popover--focus",
              file: "src/popover/popover.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/popover-focus--dark-d.png",
                width: 251,
                height: 166,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/popover-open--dark-d.png",
                width: 251,
                height: 166,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 2.78,
              areas: [[24, 64, 202.3, 78]],
              styles: [
                {
                  property: "Focus outline",
                  from: "None",
                  to: "2px",
                  part: "Popover surface"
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
          id: "menu--focus",
          title: "Menu",
          subtitle: "first item focused",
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
                url: "/pictures/menu-context.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.49,
              areas: [[29, 61, 128, 32]],
              styles: [
                {
                  property: "Focus outline",
                  from: "None",
                  to: "2px",
                  part: "Menu item"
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
      id: "1040",
      title: "Bump Storybook",
      branch: "main",
      pullRequest: null,
      author: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      outcome: "unchanged",
      startedAt: "2026-12-22T19:55:00.000Z",
      tookMs: 36000,
      note: null,
      changes: [],
      progress: null,
      failure: null
    },
    {
      id: "1039",
      title: "Larger control text",
      branch: "user/robert/type-tokens",
      pullRequest: {
        number: 128940,
        url: "https://example.com/pull/128940"
      },
      author: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      outcome: "review",
      startedAt: "2026-12-21T21:00:00.000Z",
      tookMs: 72000,
      note: null,
      changes: [
        {
          id: "text",
          title: "Control text",
          subtitle: "13px to 14px",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "button-pair--pad",
              storyId: "button--pair",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Button pair",
              after: {
                url: "/pictures/button-pair.png",
                width: 372,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-pair--pad.png",
                width: 372,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.65,
              areas: [
                [84, 44, 96, 32],
                [192, 44, 96, 32]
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
            },
            {
              id: "link-default--pad",
              storyId: "link--default",
              file: "src/link/link.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Link",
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
            },
            {
              id: "checkbox-checked--pad",
              storyId: "checkbox--checked",
              file: "src/checkbox/checkbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Checkbox checked",
              after: {
                url: "/pictures/checkbox-checked.png",
                width: 194,
                height: 112,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/checkbox-checked--pad.png",
                width: 187,
                height: 112,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 4.69,
              areas: [[56, 22, 113.2, 68]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Label"
                },
                {
                  property: "Width",
                  from: "138px",
                  to: "145.2px",
                  part: null
                }
              ],
              verdict: null
            },
            {
              id: "accordion-open--pad",
              storyId: "accordion--open",
              file: "src/accordion/accordion.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Accordion open",
              after: {
                url: "/pictures/accordion-open.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/accordion-open--pad.png",
                width: 328,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.88,
              areas: [[24, 24, 280, 108]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: "Accordion header"
                }
              ],
              verdict: null
            },
            {
              id: "radio-default--pad",
              storyId: "radio--default",
              file: "src/radio/radio.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Radio group",
              after: {
                url: "/pictures/radio-default.png",
                width: 211,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/radio-default--pad.png",
                width: 206,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.44,
              areas: [
                [56, 22, 56.3, 36],
                [144.3, 22, 42.5, 36]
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
                  from: "157.5px",
                  to: "162.8px",
                  part: "Radio group"
                }
              ],
              verdict: null
            },
            {
              id: "toast-success--pad",
              storyId: "toast--success",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Toast success",
              after: {
                url: "/pictures/toast-success.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-success--pad.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.24,
              areas: [[61, 37, 242, 46]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: null
                },
                {
                  property: "Width",
                  from: "198.4px",
                  to: "196px",
                  part: "Title"
                },
                {
                  property: "Height",
                  from: "17px",
                  to: "19px",
                  part: "Link"
                }
              ],
              verdict: null
            },
            {
              id: "tabs-vertical--pad",
              storyId: "tabs--vertical",
              file: "src/tabs/tabs.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Tabs vertical",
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
              verdict: null
            },
            {
              id: "input-error--pad",
              storyId: "input--error",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Input error",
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
              verdict: null
            },
            {
              id: "dropdown-open--pad",
              storyId: "dropdown--open",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Dropdown open",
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
          size: 550,
          spread: "14 components",
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        },
        {
          id: "radius",
          title: "Corner radius",
          subtitle: "4px to 6px",
          kind: "Overlays",
          status: "changed",
          shots: [
            {
              id: "button-pair--r6",
              storyId: "button--pair",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Button pair",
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
            },
            {
              id: "togglebutton-default--r6",
              storyId: "togglebutton--default",
              file: "src/togglebutton/togglebutton.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Toggle button",
              after: {
                url: "/pictures/togglebutton-default--r6.png",
                width: 120,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/togglebutton-default.png",
                width: 120,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.82,
              areas: [
                [24, 24, 32, 32],
                [64, 24, 32, 32]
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
            },
            {
              id: "menubutton-default--r6",
              storyId: "menubutton--default",
              file: "src/menubutton/menubutton.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Menu button",
              after: {
                url: "/pictures/menubutton-default--r6.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menubutton-default.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.36,
              areas: [[24, 24, 96, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Button"
                }
              ],
              verdict: null
            },
            {
              id: "tooltip-top--r6",
              storyId: "tooltip--top",
              file: "src/tooltip/tooltip.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Tooltip top",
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
            },
            {
              id: "select-default--r6",
              storyId: "select--default",
              file: "src/select/select.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Select",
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
              verdict: null
            },
            {
              id: "searchbox-default--r6",
              storyId: "searchbox--default",
              file: "src/searchbox/searchbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Search box",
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
            },
            {
              id: "splitbutton-default--r6",
              storyId: "splitbutton--default",
              file: "src/splitbutton/splitbutton.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Split button",
              after: {
                url: "/pictures/splitbutton-default--r6.png",
                width: 168,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/splitbutton-default.png",
                width: 168,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.21,
              areas: [
                [24, 24, 5, 4.5],
                [138.5, 24, 5, 4.5],
                [24, 50.5, 5, 5],
                [138.5, 50.5, 5, 5]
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
            },
            {
              id: "combobox-default--r6",
              storyId: "combobox--default",
              file: "src/combobox/combobox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Combobox",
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
              verdict: null
            },
            {
              id: "input-inline--r6",
              storyId: "input--inline",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Input inline",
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
              verdict: null
            }
          ],
          size: 318,
          spread: "21 components",
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        },
        {
          id: "color",
          title: "Text color",
          subtitle: "#424242 to #242424",
          kind: "Data display",
          status: "changed",
          shots: [
            {
              id: "table-default--color",
              storyId: "table--default",
              file: "src/table/table.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Table",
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
            },
            {
              id: "accordion-open--color",
              storyId: "accordion--open",
              file: "src/accordion/accordion.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Accordion open",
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
              verdict: null
            },
            {
              id: "messagebar-default--color",
              storyId: "messagebar--default",
              file: "src/messagebar/messagebar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Message bar",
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
              verdict: null
            },
            {
              id: "toast-success--color",
              storyId: "toast--success",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Toast success",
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
            },
            {
              id: "dialog-confirm--color",
              storyId: "dialog--confirm",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Dialog confirm",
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
            },
            {
              id: "list-default--color",
              storyId: "list--default",
              file: "src/list/list.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "List",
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
            },
            {
              id: "button-outline--color",
              storyId: "button--outline",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Button outline",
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
            },
            {
              id: "persona-default--color",
              storyId: "persona--default",
              file: "src/persona/persona.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Persona",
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
            },
            {
              id: "card-elevated--color",
              storyId: "card--elevated",
              file: "src/card/card.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Card elevated",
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
          size: 204,
          spread: "18 components",
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        },
        {
          id: "brand",
          title: "Brand color",
          subtitle: "#115EA3 to #0F6CBD",
          kind: "Navigation",
          status: "changed",
          shots: [
            {
              id: "splitbutton-default--brand",
              storyId: "splitbutton--default",
              file: "src/splitbutton/splitbutton.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Split button",
              after: {
                url: "/pictures/splitbutton-default.png",
                width: 168,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/splitbutton-default--brand.png",
                width: 168,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 26.04,
              areas: [[24, 24, 120, 32]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Button"
                }
              ],
              verdict: null
            },
            {
              id: "button-primary--brand",
              storyId: "button--primary",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Button primary",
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
            },
            {
              id: "rating-default--brand",
              storyId: "rating--default",
              file: "src/rating/rating.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Rating",
              after: {
                url: "/pictures/rating-default.png",
                width: 188,
                height: 76,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/rating-default--brand.png",
                width: 188,
                height: 76,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 6.62,
              areas: [[27, 27.5, 133.5, 20.5]],
              styles: [],
              verdict: null
            },
            {
              id: "switch-checked--brand",
              storyId: "switch--checked",
              file: "src/switch/switch.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Switch checked",
              after: {
                url: "/pictures/switch-checked.png",
                width: 178,
                height: 84,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/switch-checked--brand.png",
                width: 178,
                height: 84,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.5,
              areas: [[32, 32, 40, 20]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Switch"
                }
              ],
              verdict: null
            },
            {
              id: "dialog-confirm--brand",
              storyId: "dialog--confirm",
              file: "src/dialog/dialog.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Dialog confirm",
              after: {
                url: "/pictures/dialog-confirm.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/dialog-confirm--brand.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.81,
              areas: [[343, 125, 96, 32]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Button"
                }
              ],
              verdict: null
            },
            {
              id: "counterbadge-default--brand",
              storyId: "counterbadge--default",
              file: "src/counterbadge/counterbadge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Counter badge",
              after: {
                url: "/pictures/counterbadge-default.png",
                width: 152,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/counterbadge-default--brand.png",
                width: 152,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.59,
              areas: [[24, 24, 20, 20]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Badge"
                }
              ],
              verdict: null
            },
            {
              id: "slider-default--brand",
              storyId: "slider--default",
              file: "src/slider/slider.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Slider",
              after: {
                url: "/pictures/slider-default.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/slider-default--brand.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.12,
              areas: [[114, 30, 20, 20]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Slider"
                }
              ],
              verdict: null
            },
            {
              id: "checkbox-checked--brand",
              storyId: "checkbox--checked",
              file: "src/checkbox/checkbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Checkbox checked",
              after: {
                url: "/pictures/checkbox-checked.png",
                width: 194,
                height: 112,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/checkbox-checked--brand.png",
                width: 194,
                height: 112,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.04,
              areas: [[32, 32, 16, 16]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Checkbox"
                },
                {
                  property: "Border color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Checkbox"
                }
              ],
              verdict: null
            },
            {
              id: "radio-default--brand",
              storyId: "radio--default",
              file: "src/radio/radio.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Radio group",
              after: {
                url: "/pictures/radio-default.png",
                width: 211,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/radio-default--brand.png",
                width: 211,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.14,
              areas: [[32, 32, 16, 16]],
              styles: [
                {
                  property: "Border color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Radio"
                }
              ],
              verdict: null
            }
          ],
          size: 121,
          spread: "9 components",
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        },
        {
          id: "line",
          title: "Border color",
          subtitle: "#BDBDBD to #D1D1D1",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "togglebutton-default--line",
              storyId: "togglebutton--default",
              file: "src/togglebutton/togglebutton.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Toggle button",
              after: {
                url: "/pictures/togglebutton-default.png",
                width: 120,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/togglebutton-default--line.png",
                width: 120,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.38,
              areas: [
                [24, 24, 32, 32],
                [64, 24, 32, 32]
              ],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Button"
                }
              ],
              verdict: null
            },
            {
              id: "button-outline--line",
              storyId: "button--outline",
              file: "src/button/button.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Button outline",
              after: {
                url: "/pictures/button-outline.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/button-outline--line.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.1,
              areas: [[24, 24, 96, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Button"
                }
              ],
              verdict: null
            },
            {
              id: "menubutton-default--line",
              storyId: "menubutton--default",
              file: "src/menubutton/menubutton.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Menu button",
              after: {
                url: "/pictures/menubutton-default.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menubutton-default--line.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.1,
              areas: [[24, 24, 96, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Button"
                }
              ],
              verdict: null
            },
            {
              id: "searchbox-default--line",
              storyId: "searchbox--default",
              file: "src/searchbox/searchbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Search box",
              after: {
                url: "/pictures/searchbox-default.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/searchbox-default--line.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [[24, 24, 220, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Input"
                }
              ],
              verdict: null
            },
            {
              id: "select-default--line",
              storyId: "select--default",
              file: "src/select/select.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Select",
              after: {
                url: "/pictures/select-default.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/select-default--line.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [[24, 24, 200, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Select"
                }
              ],
              verdict: null
            },
            {
              id: "combobox-default--line",
              storyId: "combobox--default",
              file: "src/combobox/combobox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Combobox",
              after: {
                url: "/pictures/combobox-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/combobox-default--line.png",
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
                  part: "Combobox"
                }
              ],
              verdict: null
            },
            {
              id: "dropdown-default--line",
              storyId: "dropdown--default",
              file: "src/dropdown/dropdown.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Dropdown",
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
            },
            {
              id: "input-default--line",
              storyId: "input--default",
              file: "src/input/input.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Input",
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
              verdict: null
            },
            {
              id: "textarea-default--line",
              storyId: "textarea--default",
              file: "src/textarea/textarea.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Textarea",
              after: {
                url: "/pictures/textarea-default.png",
                width: 288,
                height: 130,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/textarea-default--line.png",
                width: 288,
                height: 130,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.91,
              areas: [[24, 50, 240, 56]],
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
          size: 62,
          spread: "12 components",
          issues: [],
          test: null,
          flaky: null,
          isUnstable: false,
          owner: null
        },
        {
          id: "new",
          title: "New stories",
          subtitle: "Rating and 2 more",
          kind: "Feedback",
          status: "new",
          shots: [
            {
              id: "rating-default",
              storyId: "rating--default",
              file: "src/rating/rating.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Rating",
              after: {
                url: "/pictures/rating-default.png",
                width: 188,
                height: 76,
                scale: 2,
                background: "#ffffff"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
              verdict: null
            },
            {
              id: "teaching-default",
              storyId: "teaching--default",
              file: "src/teaching/teaching.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Teaching popover",
              after: {
                url: "/pictures/teaching-default.png",
                width: 288,
                height: 156,
                scale: 2,
                background: "#ffffff"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
              verdict: null
            },
            {
              id: "infolabel-default",
              storyId: "infolabel--default",
              file: "src/infolabel/infolabel.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: "Info label",
              after: {
                url: "/pictures/infolabel-default.png",
                width: 168,
                height: 67,
                scale: 2,
                background: "#ffffff"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
              verdict: null
            }
          ],
          size: 17,
          spread: "3 components",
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
      id: "1038",
      title: "Rounder menus and pickers",
      branch: "user/daisy/rounder-menus",
      pullRequest: {
        number: 128922,
        url: "https://example.com/pull/128922"
      },
      author: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      outcome: "rejected",
      startedAt: "2026-12-21T20:00:00.000Z",
      tookMs: 44000,
      note: null,
      changes: [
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
                url: "/pictures/menu-context--r6.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menu-context.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.12,
              areas: [[24, 24, 138, 176]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Button"
                }
              ],
              verdict: "rejected"
            },
            {
              id: "dark-d",
              storyId: "menu--context",
              file: "src/menu/menu.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menu-context--r6--dark-d.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/menu-context--dark-d.png",
                width: 186,
                height: 224,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 0.11,
              areas: [[24, 24, 138, 176]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Button"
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
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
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
              verdict: "rejected"
            },
            {
              id: "dark-d",
              storyId: "popover--open",
              file: "src/popover/popover.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/popover-open--r6--dark-d.png",
                width: 251,
                height: 166,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/popover-open--dark-d.png",
                width: 251,
                height: 166,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 0.11,
              areas: [[77, 24, 96, 32]],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Button"
                }
              ],
              verdict: "rejected"
            },
            {
              id: "light-m",
              storyId: "popover--open",
              file: "src/popover/popover.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/popover-open--r6--light-m.png",
                width: 251,
                height: 166,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/popover-open--light-m.png",
                width: 251,
                height: 166,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.12,
              areas: [
                [24, 24, 96, 32],
                [0, 64, 202.3, 78]
              ],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Button"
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
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          }
        },
        {
          id: "splitbutton--default",
          title: "Split button",
          subtitle: "default",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "splitbutton--default",
              file: "src/splitbutton/splitbutton.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/splitbutton-default--r6.png",
                width: 168,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/splitbutton-default.png",
                width: 168,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.21,
              areas: [
                [24, 24, 5, 4.5],
                [138.5, 24, 5, 4.5],
                [24, 50.5, 5, 5],
                [138.5, 50.5, 5, 5]
              ],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Button"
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
            },
            {
              id: "light-m",
              storyId: "combobox--default",
              file: "src/combobox/combobox.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/combobox-default--r6--light-m.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/combobox-default--light-m.png",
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
            },
            {
              id: "dark-d",
              storyId: "select--default",
              file: "src/select/select.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/select-default--r6--dark-d.png",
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
              percent: 0.24,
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
          id: "togglebutton--default",
          title: "Toggle button",
          subtitle: "default",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "togglebutton--default",
              file: "src/togglebutton/togglebutton.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/togglebutton-default--r6.png",
                width: 120,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/togglebutton-default.png",
                width: 120,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.82,
              areas: [
                [24, 24, 32, 32],
                [64, 24, 32, 32]
              ],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Button"
                }
              ],
              verdict: "approved"
            },
            {
              id: "dark-d",
              storyId: "togglebutton--default",
              file: "src/togglebutton/togglebutton.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/togglebutton-default--r6--dark-d.png",
                width: 120,
                height: 80,
                scale: 2,
                background: "#292929"
              },
              before: {
                url: "/pictures/togglebutton-default--dark-d.png",
                width: 120,
                height: 80,
                scale: 2,
                background: "#292929"
              },
              isChanged: true,
              percent: 0.92,
              areas: [
                [24, 24, 32, 32],
                [64, 24, 32, 32]
              ],
              styles: [
                {
                  property: "Corner radius",
                  from: "4px",
                  to: "6px",
                  part: "Button"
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
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1037",
      title: "Split theme file",
      branch: "main",
      pullRequest: null,
      author: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      outcome: "failed",
      startedAt: "2026-12-21T20:00:00.000Z",
      tookMs: 8000,
      note: "Storybook didn’t build",
      changes: [],
      progress: null,
      failure: {
        title: "Storybook didn’t build",
        explanation: "A theme file was renamed, but one story still imports the old name.",
        log: [
          {
            text: "Building Storybook",
            isError: false
          },
          {
            text: "Error: Can’t find “./theme/light”",
            isError: true
          },
          {
            text: "   in src/stories/Button.stories.tsx, line 4",
            isError: true
          },
          {
            text: "Stopped after 8 seconds",
            isError: false
          }
        ]
      }
    },
    {
      id: "1036",
      title: "Bigger toast text",
      branch: "user/kat/toast-text",
      pullRequest: {
        number: 128907,
        url: "https://example.com/pull/128907"
      },
      author: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      outcome: "approved",
      startedAt: "2026-12-18T20:00:00.000Z",
      tookMs: 41000,
      note: null,
      changes: [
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
                url: "/pictures/toast-warning--pad.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.84,
              areas: [[61, 37, 242, 46]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: null
                },
                {
                  property: "Width",
                  from: "198.4px",
                  to: "196px",
                  part: "Title"
                },
                {
                  property: "Height",
                  from: "17px",
                  to: "19px",
                  part: "Link"
                }
              ],
              verdict: "approved"
            },
            {
              id: "light-m",
              storyId: "toast--warning",
              file: "src/toast/toast.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/toast-warning--light-m.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/toast-warning--pad--light-m.png",
                width: 340,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.84,
              areas: [[61, 37, 242, 46]],
              styles: [
                {
                  property: "Text size",
                  from: "13px",
                  to: "14px",
                  part: null
                },
                {
                  property: "Width",
                  from: "198.4px",
                  to: "196px",
                  part: "Title"
                },
                {
                  property: "Height",
                  from: "17px",
                  to: "19px",
                  part: "Link"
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
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1035",
      title: "Remove unused tokens",
      branch: "main",
      pullRequest: null,
      author: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      outcome: "unchanged",
      startedAt: "2026-12-18T19:40:00.000Z",
      tookMs: 37000,
      note: null,
      changes: [],
      progress: null,
      failure: null
    },
    {
      id: "1034",
      title: "Add tree and calendar",
      branch: "user/lydia/tree",
      pullRequest: {
        number: 128880,
        url: "https://example.com/pull/128880"
      },
      author: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      outcome: "approved",
      startedAt: "2026-12-18T19:20:00.000Z",
      tookMs: 40000,
      note: null,
      changes: [
        {
          id: "tree--nested",
          title: "Tree",
          subtitle: "nested",
          kind: "Data display",
          status: "new",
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
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
              verdict: "approved"
            },
            {
              id: "dark-d",
              storyId: "tree--nested",
              file: "src/tree/tree.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/tree-nested--dark-d.png",
                width: 278,
                height: 148,
                scale: 2,
                background: "#292929"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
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
          id: "calendar--open",
          title: "Calendar",
          subtitle: "open",
          kind: "Actions",
          status: "new",
          shots: [
            {
              id: "light-d",
              storyId: "calendar--open",
              file: "src/calendar/calendar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/calendar-open.png",
                width: 268,
                height: 268,
                scale: 2,
                background: "#ffffff"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
              verdict: "approved"
            },
            {
              id: "light-m",
              storyId: "calendar--open",
              file: "src/calendar/calendar.stories.tsx",
              modeId: "light-m",
              label: "Light, 390 × 844",
              example: null,
              after: {
                url: "/pictures/calendar-open--light-m.png",
                width: 268,
                height: 268,
                scale: 2,
                background: "#ffffff"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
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
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1033",
      title: "Lighter input borders",
      branch: "user/mona/input-borders",
      pullRequest: {
        number: 128871,
        url: "https://example.com/pull/128871"
      },
      author: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      outcome: "approved",
      startedAt: "2026-12-17T19:00:00.000Z",
      tookMs: 39000,
      note: null,
      changes: [
        {
          id: "togglebutton--default",
          title: "Toggle button",
          subtitle: "default",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "togglebutton--default",
              file: "src/togglebutton/togglebutton.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/togglebutton-default.png",
                width: 120,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/togglebutton-default--line.png",
                width: 120,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.38,
              areas: [
                [24, 24, 32, 32],
                [64, 24, 32, 32]
              ],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Button"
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
                url: "/pictures/button-outline--line.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.1,
              areas: [[24, 24, 96, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Button"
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
          id: "menubutton--default",
          title: "Menu button",
          subtitle: "default",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "menubutton--default",
              file: "src/menubutton/menubutton.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/menubutton-default.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/menubutton-default--line.png",
                width: 144,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.1,
              areas: [[24, 24, 96, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Button"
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
                url: "/pictures/searchbox-default.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/searchbox-default--line.png",
                width: 268,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [[24, 24, 220, 32]],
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
                url: "/pictures/select-default.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/select-default--line.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.28,
              areas: [[24, 24, 200, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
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
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1032",
      title: "Brighter brand blue",
      branch: "user/lydia/brand-blue",
      pullRequest: {
        number: 128866,
        url: "https://example.com/pull/128866"
      },
      author: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      outcome: "approved",
      startedAt: "2026-12-17T18:40:00.000Z",
      tookMs: 40000,
      note: null,
      changes: [
        {
          id: "splitbutton--default",
          title: "Split button",
          subtitle: "default",
          kind: "Actions",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "splitbutton--default",
              file: "src/splitbutton/splitbutton.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/splitbutton-default.png",
                width: 168,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/splitbutton-default--brand.png",
                width: 168,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 26.04,
              areas: [[24, 24, 120, 32]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Button"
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
          id: "rating--default",
          title: "Rating",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "rating--default",
              file: "src/rating/rating.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/rating-default.png",
                width: 188,
                height: 76,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/rating-default--brand.png",
                width: 188,
                height: 76,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 6.62,
              areas: [[27, 27.5, 133.5, 20.5]],
              styles: [],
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
          id: "switch--checked",
          title: "Switch",
          subtitle: "checked",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "switch--checked",
              file: "src/switch/switch.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/switch-checked.png",
                width: 178,
                height: 84,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/switch-checked--brand.png",
                width: 178,
                height: 84,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 3.5,
              areas: [[32, 32, 40, 20]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Switch"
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
                url: "/pictures/dialog-confirm--brand.png",
                width: 488,
                height: 206,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.81,
              areas: [[343, 125, 96, 32]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Button"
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
          id: "counterbadge--default",
          title: "Counter badge",
          subtitle: "default",
          kind: "Feedback",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "counterbadge--default",
              file: "src/counterbadge/counterbadge.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/counterbadge-default.png",
                width: 152,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/counterbadge-default--brand.png",
                width: 152,
                height: 68,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.59,
              areas: [[24, 24, 20, 20]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Badge"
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
          id: "slider--default",
          title: "Slider",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "slider--default",
              file: "src/slider/slider.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/slider-default.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/slider-default--brand.png",
                width: 248,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 2.12,
              areas: [[114, 30, 20, 20]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Slider"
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
          id: "checkbox--checked",
          title: "Checkbox",
          subtitle: "checked",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "checkbox--checked",
              file: "src/checkbox/checkbox.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/checkbox-checked.png",
                width: 194,
                height: 112,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/checkbox-checked--brand.png",
                width: 194,
                height: 112,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 1.04,
              areas: [[32, 32, 16, 16]],
              styles: [
                {
                  property: "Fill color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Checkbox"
                },
                {
                  property: "Border color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Checkbox"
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
          id: "radio--default",
          title: "Radio group",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "radio--default",
              file: "src/radio/radio.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/radio-default.png",
                width: 211,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/radio-default--brand.png",
                width: 211,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.14,
              areas: [[32, 32, 16, 16]],
              styles: [
                {
                  property: "Border color",
                  from: "#115EA3",
                  to: "#0F6CBD",
                  part: "Radio"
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
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1031",
      title: "Upgrade React",
      branch: "main",
      pullRequest: null,
      author: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      outcome: "unchanged",
      startedAt: "2026-12-16T18:20:00.000Z",
      tookMs: 35000,
      note: null,
      changes: [],
      progress: null,
      failure: null
    },
    {
      id: "1030",
      title: "New feedback components",
      branch: "user/daisy/feedback",
      pullRequest: {
        number: 128852,
        url: "https://example.com/pull/128852"
      },
      author: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      outcome: "approved",
      startedAt: "2026-12-16T18:00:00.000Z",
      tookMs: 38000,
      note: null,
      changes: [
        {
          id: "progressbar--default",
          title: "Progress bar",
          subtitle: "default",
          kind: "Feedback",
          status: "new",
          shots: [
            {
              id: "light-d",
              storyId: "progressbar--default",
              file: "src/progressbar/progressbar.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/progressbar-default.png",
                width: 268,
                height: 94,
                scale: 2,
                background: "#ffffff"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
              verdict: "approved"
            },
            {
              id: "dark-d",
              storyId: "progressbar--default",
              file: "src/progressbar/progressbar.stories.tsx",
              modeId: "dark-d",
              label: "Dark, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/progressbar-default--dark-d.png",
                width: 268,
                height: 94,
                scale: 2,
                background: "#292929"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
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
          id: "skeleton--default",
          title: "Skeleton",
          subtitle: "default",
          kind: "Feedback",
          status: "new",
          shots: [
            {
              id: "light-d",
              storyId: "skeleton--default",
              file: "src/skeleton/skeleton.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/skeleton-default.png",
                width: 268,
                height: 132,
                scale: 2,
                background: "#ffffff"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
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
          id: "spinner--default",
          title: "Spinner",
          subtitle: "default",
          kind: "Feedback",
          status: "new",
          shots: [
            {
              id: "light-d",
              storyId: "spinner--default",
              file: "src/spinner/spinner.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/spinner-default.png",
                width: 150,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: null,
              isChanged: true,
              percent: null,
              areas: [],
              styles: [],
              verdict: "approved"
            }
          ],
          size: null,
          spread: null,
          issues: [],
          test: null,
          flaky: {
            evidence: "2 of the last 50 runs"
          },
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
      id: "1029",
      title: "Lighter button borders",
      branch: "user/lydia/button-borders",
      pullRequest: {
        number: 128848,
        url: "https://example.com/pull/128848"
      },
      author: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      outcome: "approved",
      startedAt: "2026-12-15T17:40:00.000Z",
      tookMs: 39000,
      note: null,
      changes: [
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
                url: "/pictures/combobox-default.png",
                width: 298,
                height: 80,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/combobox-default--line.png",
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
          id: "textarea--default",
          title: "Textarea",
          subtitle: "default",
          kind: "Inputs",
          status: "changed",
          shots: [
            {
              id: "light-d",
              storyId: "textarea--default",
              file: "src/textarea/textarea.stories.tsx",
              modeId: "light-d",
              label: "Light, 1280 × 800",
              example: null,
              after: {
                url: "/pictures/textarea-default.png",
                width: 288,
                height: 130,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/textarea-default--line.png",
                width: 288,
                height: 130,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.91,
              areas: [[24, 50, 240, 56]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Textarea"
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
                url: "/pictures/tooltip-top.png",
                width: 143,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              before: {
                url: "/pictures/tooltip-top--line.png",
                width: 143,
                height: 120,
                scale: 2,
                background: "#ffffff"
              },
              isChanged: true,
              percent: 0.67,
              areas: [[55.5, 64, 32, 32]],
              styles: [
                {
                  property: "Border color",
                  from: "#BDBDBD",
                  to: "#D1D1D1",
                  part: "Button"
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
        }
      ],
      progress: null,
      failure: null
    },
    {
      id: "1028",
      title: "Shorten tooltip delay",
      branch: "main",
      pullRequest: null,
      author: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      outcome: "unchanged",
      startedAt: "2026-12-15T17:20:00.000Z",
      tookMs: 35000,
      note: null,
      changes: [],
      progress: null,
      failure: null
    }
  ],
  components: [
    {
      id: "button-primary",
      name: "Button",
      kind: "Actions",
      picture: {
        url: "/pictures/button-primary.png",
        width: 154,
        height: 80,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "ada",
        name: "Ada Kowalski",
        email: "ada@contoso.com"
      },
      storyCount: 11,
      issueCount: 2,
      isInReview: true,
      changedAt: "2026-12-12T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        },
        {
          id: "light-m",
          theme: "Light",
          width: 390,
          height: 844,
          storyCount: 287
        },
        {
          id: "hc-d",
          theme: "High contrast",
          width: 1280,
          height: 800,
          storyCount: 24
        }
      ],
      stories: [
        {
          id: "button--primary",
          name: "Primary",
          file: "src/button/button.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/button-primary.png",
              width: 154,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/button-primary--dark-d.png",
              width: 154,
              height: 80,
              scale: 2,
              background: "#292929"
            },
            "hc-d": {
              url: "/pictures/button-primary--hc-d.png",
              width: 154,
              height: 80,
              scale: 2,
              background: "#000000"
            }
          }
        },
        {
          id: "button--subtle",
          name: "Subtle",
          file: "src/button/button.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/button-subtle.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/button-subtle--dark-d.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "button--outline",
          name: "Outline",
          file: "src/button/button.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/button-outline.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/button-outline--dark-d.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "button--icon",
          name: "Icon",
          file: "src/button/button.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/button-icon.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/button-icon--dark-d.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "button--disabled",
          name: "Disabled",
          file: "src/button/button.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/button-disabled.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/button-disabled--dark-d.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "button--small",
          name: "Small",
          file: "src/button/button.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/button-small.png",
              width: 112,
              height: 72,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/button-small--dark-d.png",
              width: 112,
              height: 72,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "button--loading",
          name: "Loading",
          file: "src/button/button.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/button-loading.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/button-loading--dark-d.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "button--large",
          name: "Large",
          file: "src/button/button.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/button-large.png",
              width: 144,
              height: 88,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/button-large--dark-d.png",
              width: 144,
              height: 88,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "button--compact",
          name: "Compact",
          file: "src/button/button.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/button-compact.png",
              width: 112,
              height: 72,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/button-compact--dark-d.png",
              width: 112,
              height: 72,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "button--form",
          name: "Form",
          file: "src/button/button.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/button-form.png",
              width: 410,
              height: 124,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/button-form--dark-d.png",
              width: 410,
              height: 124,
              scale: 2,
              background: "#292929"
            },
            "light-m": {
              url: "/pictures/button-form--light-m.png",
              width: 328,
              height: 144,
              scale: 2,
              background: "#ffffff"
            },
            "hc-d": {
              url: "/pictures/button-form--hc-d.png",
              width: 410,
              height: 124,
              scale: 2,
              background: "#000000"
            }
          }
        },
        {
          id: "button--pair",
          name: "Pair",
          file: "src/button/button.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/button-pair.png",
              width: 372,
              height: 120,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/button-pair--dark-d.png",
              width: 372,
              height: 120,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: [
        {
          id: "v4",
          title: "Rounder buttons",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          approvedAt: "2026-12-12T20:00:00.000Z",
          shot: {
            id: "v4",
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
              url: "/pictures/button-primary--v3.png",
              width: 154,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            isChanged: true,
            percent: 0.15,
            areas: [[24, 24, 106, 32]],
            styles: [
              {
                property: "Corner radius",
                from: "0px",
                to: "4px",
                part: "Button"
              }
            ],
            verdict: "approved",
            hasFailed: false,
            parts: [],
            toDecide: null,
            test: null,
            passedRules: null,
            checkOffBy: null
          }
        },
        {
          id: "v3",
          title: "Roomier buttons",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          approvedAt: "2026-12-02T20:00:00.000Z",
          shot: {
            id: "v3",
            storyId: "button--primary",
            file: "src/button/button.stories.tsx",
            modeId: "light-d",
            label: "Light, 1280 × 800",
            example: null,
            after: {
              url: "/pictures/button-primary--v3.png",
              width: 154,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            before: {
              url: "/pictures/button-primary--v2.png",
              width: 146,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            isChanged: true,
            percent: 5.42,
            areas: [[24, 24, 106, 32]],
            styles: [
              {
                property: "Side padding",
                from: "8px",
                to: "12px",
                part: "Button"
              },
              {
                property: "Width",
                from: "98px",
                to: "106px",
                part: "Button"
              }
            ],
            verdict: "approved",
            hasFailed: false,
            parts: [],
            toDecide: null,
            test: null,
            passedRules: null,
            checkOffBy: null
          }
        },
        {
          id: "v2",
          title: "New brand color",
          author: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          },
          approvedAt: "2026-11-14T20:00:00.000Z",
          shot: {
            id: "v2",
            storyId: "button--primary",
            file: "src/button/button.stories.tsx",
            modeId: "light-d",
            label: "Light, 1280 × 800",
            example: null,
            after: {
              url: "/pictures/button-primary--v2.png",
              width: 146,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            before: {
              url: "/pictures/button-primary--v1.png",
              width: 146,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            isChanged: true,
            percent: 24.27,
            areas: [[24, 24, 98, 32]],
            styles: [
              {
                property: "Fill color",
                from: "#2886DE",
                to: "#0F6CBD",
                part: "Button"
              }
            ],
            verdict: "approved",
            hasFailed: false,
            parts: [],
            toDecide: null,
            test: null,
            passedRules: null,
            checkOffBy: null
          }
        }
      ]
    },
    {
      id: "compound-default",
      name: "Compound button",
      kind: "Actions",
      picture: {
        url: "/pictures/compound-default.png",
        width: 287,
        height: 120,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "ada",
        name: "Ada Kowalski",
        email: "ada@contoso.com"
      },
      storyCount: 5,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-12-02T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "compound--default",
          name: "Default",
          file: "src/compound/compound.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/compound-default.png",
              width: 287,
              height: 120,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/compound-default--dark-d.png",
              width: 287,
              height: 120,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "menubutton-default",
      name: "Menu button",
      kind: "Actions",
      picture: {
        url: "/pictures/menubutton-default.png",
        width: 144,
        height: 80,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "ada",
        name: "Ada Kowalski",
        email: "ada@contoso.com"
      },
      storyCount: 5,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-12-02T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "menubutton--default",
          name: "Default",
          file: "src/menubutton/menubutton.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/menubutton-default.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/menubutton-default--dark-d.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "splitbutton-default",
      name: "Split button",
      kind: "Actions",
      picture: {
        url: "/pictures/splitbutton-default.png",
        width: 168,
        height: 80,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "ada",
        name: "Ada Kowalski",
        email: "ada@contoso.com"
      },
      storyCount: 4,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-12-02T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        }
      ],
      stories: [
        {
          id: "splitbutton--default",
          name: "Default",
          file: "src/splitbutton/splitbutton.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/splitbutton-default.png",
              width: 168,
              height: 80,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "togglebutton-default",
      name: "Toggle button",
      kind: "Actions",
      picture: {
        url: "/pictures/togglebutton-default.png",
        width: 120,
        height: 80,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "ada",
        name: "Ada Kowalski",
        email: "ada@contoso.com"
      },
      storyCount: 6,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-11-21T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "togglebutton--default",
          name: "Default",
          file: "src/togglebutton/togglebutton.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/togglebutton-default.png",
              width: 120,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/togglebutton-default--dark-d.png",
              width: 120,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "checkbox-checked",
      name: "Checkbox",
      kind: "Inputs",
      picture: {
        url: "/pictures/checkbox-checked.png",
        width: 194,
        height: 112,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      storyCount: 6,
      issueCount: 0,
      isInReview: true,
      changedAt: "2026-12-12T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        }
      ],
      stories: [
        {
          id: "checkbox--checked",
          name: "Checked",
          file: "src/checkbox/checkbox.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/checkbox-checked.png",
              width: 194,
              height: 112,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "combobox-default",
      name: "Combobox",
      kind: "Inputs",
      picture: {
        url: "/pictures/combobox-default.png",
        width: 298,
        height: 80,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      storyCount: 9,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-11-20T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "light-m",
          theme: "Light",
          width: 390,
          height: 844,
          storyCount: 287
        }
      ],
      stories: [
        {
          id: "combobox--default",
          name: "Default",
          file: "src/combobox/combobox.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/combobox-default.png",
              width: 298,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "light-m": {
              url: "/pictures/combobox-default--light-m.png",
              width: 298,
              height: 80,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "dropdown-open",
      name: "Dropdown",
      kind: "Inputs",
      picture: {
        url: "/pictures/dropdown-open.png",
        width: 298,
        height: 224,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      storyCount: 9,
      issueCount: 0,
      isInReview: true,
      changedAt: "2026-12-09T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        },
        {
          id: "light-m",
          theme: "Light",
          width: 390,
          height: 844,
          storyCount: 287
        },
        {
          id: "dark-m",
          theme: "Dark",
          width: 390,
          height: 844,
          storyCount: 236
        }
      ],
      stories: [
        {
          id: "dropdown--open",
          name: "Open",
          file: "src/dropdown/dropdown.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/dropdown-open.png",
              width: 298,
              height: 224,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/dropdown-open--dark-d.png",
              width: 298,
              height: 224,
              scale: 2,
              background: "#292929"
            },
            "light-m": {
              url: "/pictures/dropdown-open--light-m.png",
              width: 298,
              height: 224,
              scale: 2,
              background: "#ffffff"
            },
            "dark-m": {
              url: "/pictures/dropdown-open--dark-m.png",
              width: 298,
              height: 224,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "dropdown--multiple",
          name: "Multiple",
          file: "src/dropdown/dropdown.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/dropdown-multiple.png",
              width: 298,
              height: 224,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/dropdown-multiple--dark-d.png",
              width: 298,
              height: 224,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "dropdown--default",
          name: "Default",
          file: "src/dropdown/dropdown.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/dropdown-default.png",
              width: 298,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/dropdown-default--dark-d.png",
              width: 298,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "field-default",
      name: "Field",
      kind: "Inputs",
      picture: {
        url: "/pictures/field-default.png",
        width: 288,
        height: 124,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      storyCount: 4,
      issueCount: 1,
      isInReview: true,
      changedAt: "2026-11-18T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        },
        {
          id: "light-m",
          theme: "Light",
          width: 390,
          height: 844,
          storyCount: 287
        }
      ],
      stories: [
        {
          id: "field--default",
          name: "Default",
          file: "src/field/field.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/field-default.png",
              width: 288,
              height: 124,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/field-default--dark-d.png",
              width: 288,
              height: 124,
              scale: 2,
              background: "#292929"
            },
            "light-m": {
              url: "/pictures/field-default--light-m.png",
              width: 288,
              height: 124,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "field--order",
          name: "Order",
          file: "src/field/field.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/field-order.png",
              width: 288,
              height: 220,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "input-default",
      name: "Input",
      kind: "Inputs",
      picture: {
        url: "/pictures/input-default.png",
        width: 288,
        height: 106,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      storyCount: 11,
      issueCount: 0,
      isInReview: true,
      changedAt: "2026-12-11T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "input--error",
          name: "Error",
          file: "src/input/input.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/input-error.png",
              width: 308,
              height: 124,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/input-error--dark-d.png",
              width: 308,
              height: 124,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "input--default",
          name: "Default",
          file: "src/input/input.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/input-default.png",
              width: 288,
              height: 106,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/input-default--dark-d.png",
              width: 288,
              height: 106,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "input--inline",
          name: "Inline",
          file: "src/input/input.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/input-inline.png",
              width: 328,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/input-inline--dark-d.png",
              width: 328,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "radio-default",
      name: "Radio group",
      kind: "Inputs",
      picture: {
        url: "/pictures/radio-default.png",
        width: 211,
        height: 80,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      storyCount: 4,
      issueCount: 0,
      isInReview: true,
      changedAt: "2026-11-18T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "radio--default",
          name: "Default",
          file: "src/radio/radio.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/radio-default.png",
              width: 211,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/radio-default--dark-d.png",
              width: 211,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "rating-default",
      name: "Rating",
      kind: "Inputs",
      picture: {
        url: "/pictures/rating-default.png",
        width: 188,
        height: 76,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      storyCount: 5,
      issueCount: 1,
      isInReview: false,
      changedAt: "2026-12-01T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "rating--default",
          name: "Default",
          file: "src/rating/rating.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/rating-default.png",
              width: 188,
              height: 76,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/rating-default--dark-d.png",
              width: 188,
              height: 76,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "rating--count",
          name: "Count",
          file: "src/rating/rating.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/rating-count.png",
              width: 278,
              height: 76,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "searchbox-default",
      name: "Search box",
      kind: "Inputs",
      picture: {
        url: "/pictures/searchbox-default.png",
        width: 268,
        height: 80,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      storyCount: 5,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-11-20T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "searchbox--default",
          name: "Default",
          file: "src/searchbox/searchbox.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/searchbox-default.png",
              width: 268,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/searchbox-default--dark-d.png",
              width: 268,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "select-default",
      name: "Select",
      kind: "Inputs",
      picture: {
        url: "/pictures/select-default.png",
        width: 248,
        height: 80,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      storyCount: 4,
      issueCount: 1,
      isInReview: false,
      changedAt: "2026-11-20T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "select--default",
          name: "Default",
          file: "src/select/select.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/select-default.png",
              width: 248,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/select-default--dark-d.png",
              width: 248,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "slider-default",
      name: "Slider",
      kind: "Inputs",
      picture: {
        url: "/pictures/slider-default.png",
        width: 248,
        height: 80,
        scale: 2,
        background: "#ffffff"
      },
      owner: null,
      storyCount: 5,
      issueCount: 1,
      isInReview: false,
      changedAt: "2026-11-18T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "slider--default",
          name: "Default",
          file: "src/slider/slider.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/slider-default.png",
              width: 248,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/slider-default--dark-d.png",
              width: 248,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "switch-checked",
      name: "Switch",
      kind: "Inputs",
      picture: {
        url: "/pictures/switch-checked.png",
        width: 178,
        height: 84,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      storyCount: 4,
      issueCount: 0,
      isInReview: true,
      changedAt: "2026-12-02T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "switch--checked",
          name: "Checked",
          file: "src/switch/switch.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/switch-checked.png",
              width: 178,
              height: 84,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/switch-checked--dark-d.png",
              width: 178,
              height: 84,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "switch--default",
          name: "Default",
          file: "src/switch/switch.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/switch-default.png",
              width: 178,
              height: 84,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/switch-default--dark-d.png",
              width: 178,
              height: 84,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "textarea-default",
      name: "Textarea",
      kind: "Inputs",
      picture: {
        url: "/pictures/textarea-default.png",
        width: 288,
        height: 130,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      storyCount: 5,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-11-18T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "textarea--default",
          name: "Default",
          file: "src/textarea/textarea.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/textarea-default.png",
              width: 288,
              height: 130,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/textarea-default--dark-d.png",
              width: 288,
              height: 130,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "accordion-open",
      name: "Accordion",
      kind: "Navigation",
      picture: {
        url: "/pictures/accordion-open.png",
        width: 328,
        height: 156,
        scale: 2,
        background: "#ffffff"
      },
      owner: null,
      storyCount: 5,
      issueCount: 1,
      isInReview: true,
      changedAt: "2026-12-01T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "light-m",
          theme: "Light",
          width: 390,
          height: 844,
          storyCount: 287
        },
        {
          id: "light-t",
          theme: "Light",
          width: 820,
          height: 1180,
          storyCount: 181
        }
      ],
      stories: [
        {
          id: "accordion--open",
          name: "Open",
          file: "src/accordion/accordion.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/accordion-open.png",
              width: 328,
              height: 156,
              scale: 2,
              background: "#ffffff"
            },
            "light-m": {
              url: "/pictures/accordion-open--light-m.png",
              width: 328,
              height: 156,
              scale: 2,
              background: "#ffffff"
            },
            "light-t": {
              url: "/pictures/accordion-open--light-t.png",
              width: 328,
              height: 156,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "accordion--headings",
          name: "Headings",
          file: "src/accordion/accordion.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/accordion-headings.png",
              width: 328,
              height: 172,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "breadcrumb-default",
      name: "Breadcrumb",
      kind: "Navigation",
      picture: {
        url: "/pictures/breadcrumb-default.png",
        width: 225,
        height: 80,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      storyCount: 4,
      issueCount: 0,
      isInReview: true,
      changedAt: "2026-12-02T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "light-m",
          theme: "Light",
          width: 390,
          height: 844,
          storyCount: 287
        }
      ],
      stories: [
        {
          id: "breadcrumb--default",
          name: "Default",
          file: "src/breadcrumb/breadcrumb.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/breadcrumb-default.png",
              width: 225,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "light-m": {
              url: "/pictures/breadcrumb-default--light-m.png",
              width: 225,
              height: 80,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "carousel-default",
      name: "Carousel",
      kind: "Navigation",
      picture: {
        url: "/pictures/carousel-default.png",
        width: 416,
        height: 138,
        scale: 2,
        background: "#ffffff"
      },
      owner: null,
      storyCount: 5,
      issueCount: 4,
      isInReview: false,
      changedAt: "2026-11-18T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "carousel--default",
          name: "Default",
          file: "src/carousel/carousel.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/carousel-default.png",
              width: 416,
              height: 138,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/carousel-default--dark-d.png",
              width: 416,
              height: 138,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "carousel--caption",
          name: "Caption",
          file: "src/carousel/carousel.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/carousel-caption.png",
              width: 268,
              height: 186,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "carousel--photos",
          name: "Photos",
          file: "src/carousel/carousel.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/carousel-photos.png",
              width: 268,
              height: 158,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "carousel--dots",
          name: "Dots",
          file: "src/carousel/carousel.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/carousel-dots.png",
              width: 268,
              height: 176,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "carousel--strip",
          name: "Strip",
          file: "src/carousel/carousel.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/carousel-strip.png",
              width: 308,
              height: 123,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "link-default",
      name: "Link",
      kind: "Navigation",
      picture: {
        url: "/pictures/link-default.png",
        width: 216,
        height: 67,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      storyCount: 6,
      issueCount: 1,
      isInReview: false,
      changedAt: "2026-10-14T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "link--default",
          name: "Default",
          file: "src/link/link.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/link-default.png",
              width: 216,
              height: 67,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/link-default--dark-d.png",
              width: 216,
              height: 67,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "link--inline",
          name: "Inline",
          file: "src/link/link.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/link-inline.png",
              width: 327,
              height: 67,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "nav-default",
      name: "Nav",
      kind: "Navigation",
      picture: {
        url: "/pictures/nav-default.png",
        width: 228,
        height: 168,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      storyCount: 8,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-12-10T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "nav--default",
          name: "Default",
          file: "src/nav/nav.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/nav-default.png",
              width: 228,
              height: 168,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/nav-default--dark-d.png",
              width: 228,
              height: 168,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "tabs-vertical",
      name: "Tabs",
      kind: "Navigation",
      picture: {
        url: "/pictures/tabs-vertical.png",
        width: 208,
        height: 176,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      storyCount: 10,
      issueCount: 0,
      isInReview: true,
      changedAt: "2026-12-10T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "light-m",
          theme: "Light",
          width: 390,
          height: 844,
          storyCount: 287
        },
        {
          id: "light-t",
          theme: "Light",
          width: 820,
          height: 1180,
          storyCount: 181
        }
      ],
      stories: [
        {
          id: "tabs--vertical",
          name: "Vertical",
          file: "src/tabs/tabs.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/tabs-vertical.png",
              width: 208,
              height: 176,
              scale: 2,
              background: "#ffffff"
            },
            "light-m": {
              url: "/pictures/tabs-vertical--light-m.png",
              width: 208,
              height: 176,
              scale: 2,
              background: "#ffffff"
            },
            "light-t": {
              url: "/pictures/tabs-vertical--light-t.png",
              width: 208,
              height: 176,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "dialog-default",
      name: "Dialog",
      kind: "Overlays",
      picture: {
        url: "/pictures/dialog-default.png",
        width: 488,
        height: 218,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      storyCount: 12,
      issueCount: 0,
      isInReview: true,
      changedAt: "2026-12-04T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        },
        {
          id: "light-m",
          theme: "Light",
          width: 390,
          height: 844,
          storyCount: 287
        }
      ],
      stories: [
        {
          id: "dialog--default",
          name: "Default",
          file: "src/dialog/dialog.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/dialog-default.png",
              width: 488,
              height: 218,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/dialog-default--dark-d.png",
              width: 488,
              height: 218,
              scale: 2,
              background: "#292929"
            },
            "light-m": {
              url: "/pictures/dialog-default--light-m.png",
              width: 390,
              height: 266,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "dialog--focus",
          name: "Focus",
          file: "src/dialog/dialog.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/dialog-focus.png",
              width: 488,
              height: 206,
              scale: 2,
              background: "#ffffff"
            },
            "light-m": {
              url: "/pictures/dialog-focus--light-m.png",
              width: 390,
              height: 266,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "dialog--confirm",
          name: "Confirm",
          file: "src/dialog/dialog.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/dialog-confirm.png",
              width: 488,
              height: 206,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/dialog-confirm--dark-d.png",
              width: 488,
              height: 206,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "drawer-wide",
      name: "Drawer",
      kind: "Overlays",
      picture: {
        url: "/pictures/drawer-wide.png",
        width: 368,
        height: 238,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      storyCount: 7,
      issueCount: 2,
      isInReview: false,
      changedAt: "2026-12-09T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "drawer--wide",
          name: "Wide",
          file: "src/drawer/drawer.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/drawer-wide.png",
              width: 368,
              height: 238,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/drawer-wide--dark-d.png",
              width: 368,
              height: 238,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "drawer--hint",
          name: "Hint",
          file: "src/drawer/drawer.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/drawer-hint.png",
              width: 348,
              height: 222,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "drawer--sections",
          name: "Sections",
          file: "src/drawer/drawer.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/drawer-sections.png",
              width: 348,
              height: 224,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "menu-context",
      name: "Menu",
      kind: "Overlays",
      picture: {
        url: "/pictures/menu-context.png",
        width: 186,
        height: 224,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      storyCount: 11,
      issueCount: 0,
      isInReview: true,
      changedAt: "2026-12-14T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "menu--focus",
          name: "Focus",
          file: "src/menu/menu.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/menu-focus.png",
              width: 186,
              height: 224,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "menu--nested",
          name: "Nested",
          file: "src/menu/menu.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/menu-nested.png",
              width: 319,
              height: 253,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/menu-nested--dark-d.png",
              width: 319,
              height: 253,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "menu--context",
          name: "Context",
          file: "src/menu/menu.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/menu-context.png",
              width: 186,
              height: 224,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/menu-context--dark-d.png",
              width: 186,
              height: 224,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "popover-open",
      name: "Popover",
      kind: "Overlays",
      picture: {
        url: "/pictures/popover-open.png",
        width: 251,
        height: 166,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      storyCount: 6,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-11-21T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        },
        {
          id: "light-m",
          theme: "Light",
          width: 390,
          height: 844,
          storyCount: 287
        }
      ],
      stories: [
        {
          id: "popover--focus",
          name: "Focus",
          file: "src/popover/popover.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/popover-focus.png",
              width: 251,
              height: 166,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/popover-focus--dark-d.png",
              width: 251,
              height: 166,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "popover--open",
          name: "Open",
          file: "src/popover/popover.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/popover-open.png",
              width: 251,
              height: 166,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/popover-open--dark-d.png",
              width: 251,
              height: 166,
              scale: 2,
              background: "#292929"
            },
            "light-m": {
              url: "/pictures/popover-open--light-m.png",
              width: 251,
              height: 166,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "teaching-default",
      name: "Teaching popover",
      kind: "Overlays",
      picture: {
        url: "/pictures/teaching-default.png",
        width: 288,
        height: 156,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      storyCount: 5,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-11-21T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "teaching--default",
          name: "Default",
          file: "src/teaching/teaching.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/teaching-default.png",
              width: 288,
              height: 156,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/teaching-default--dark-d.png",
              width: 288,
              height: 156,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "toast-success",
      name: "Toast",
      kind: "Overlays",
      picture: {
        url: "/pictures/toast-success.png",
        width: 340,
        height: 120,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      storyCount: 9,
      issueCount: 0,
      isInReview: true,
      changedAt: "2026-12-20T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        },
        {
          id: "light-m",
          theme: "Light",
          width: 390,
          height: 844,
          storyCount: 287
        }
      ],
      stories: [
        {
          id: "toast--success",
          name: "Success",
          file: "src/toast/toast.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/toast-success.png",
              width: 340,
              height: 120,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/toast-success--dark-d.png",
              width: 340,
              height: 120,
              scale: 2,
              background: "#292929"
            },
            "light-m": {
              url: "/pictures/toast-success--light-m.png",
              width: 340,
              height: 120,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "toast--warning",
          name: "Warning",
          file: "src/toast/toast.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/toast-warning.png",
              width: 340,
              height: 120,
              scale: 2,
              background: "#ffffff"
            },
            "light-m": {
              url: "/pictures/toast-warning--light-m.png",
              width: 340,
              height: 120,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "tooltip-bottom",
      name: "Tooltip",
      kind: "Overlays",
      picture: {
        url: "/pictures/tooltip-bottom.png",
        width: 135,
        height: 118,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      storyCount: 6,
      issueCount: 0,
      isInReview: true,
      changedAt: "2026-12-15T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "tooltip--bottom",
          name: "Bottom",
          file: "src/tooltip/tooltip.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/tooltip-bottom.png",
              width: 135,
              height: 118,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/tooltip-bottom--dark-d.png",
              width: 135,
              height: 118,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "tooltip--top",
          name: "Top",
          file: "src/tooltip/tooltip.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/tooltip-top.png",
              width: 143,
              height: 120,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/tooltip-top--dark-d.png",
              width: 143,
              height: 120,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "badge-danger",
      name: "Badge",
      kind: "Feedback",
      picture: {
        url: "/pictures/badge-danger.png",
        width: 201,
        height: 68,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      storyCount: 10,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-12-08T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "badge--danger",
          name: "Danger",
          file: "src/badge/badge.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/badge-danger.png",
              width: 201,
              height: 68,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/badge-danger--dark-d.png",
              width: 201,
              height: 68,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "badge--square",
          name: "Square",
          file: "src/badge/badge.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/badge-square.png",
              width: 133,
              height: 68,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/badge-square--dark-d.png",
              width: 133,
              height: 68,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "counterbadge-default",
      name: "Counter badge",
      kind: "Feedback",
      picture: {
        url: "/pictures/counterbadge-default.png",
        width: 152,
        height: 68,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      storyCount: 5,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-12-08T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "counterbadge--default",
          name: "Default",
          file: "src/counterbadge/counterbadge.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/counterbadge-default.png",
              width: 152,
              height: 68,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/counterbadge-default--dark-d.png",
              width: 152,
              height: 68,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "infolabel-default",
      name: "Info label",
      kind: "Feedback",
      picture: {
        url: "/pictures/infolabel-default.png",
        width: 168,
        height: 67,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      storyCount: 3,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-10-14T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "infolabel--default",
          name: "Default",
          file: "src/infolabel/infolabel.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/infolabel-default.png",
              width: 168,
              height: 67,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/infolabel-default--dark-d.png",
              width: 168,
              height: 67,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "messagebar-default",
      name: "Message bar",
      kind: "Feedback",
      picture: {
        url: "/pictures/messagebar-default.png",
        width: 368,
        height: 128,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      storyCount: 8,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-12-03T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "messagebar--default",
          name: "Default",
          file: "src/messagebar/messagebar.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/messagebar-default.png",
              width: 368,
              height: 128,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/messagebar-default--dark-d.png",
              width: 368,
              height: 128,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "progressbar-default",
      name: "Progress bar",
      kind: "Feedback",
      picture: {
        url: "/pictures/progressbar-default.png",
        width: 268,
        height: 94,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      storyCount: 6,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-12-03T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "progressbar--default",
          name: "Default",
          file: "src/progressbar/progressbar.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/progressbar-default.png",
              width: 268,
              height: 94,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/progressbar-default--dark-d.png",
              width: 268,
              height: 94,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "skeleton-default",
      name: "Skeleton",
      kind: "Feedback",
      picture: {
        url: "/pictures/skeleton-default.png",
        width: 268,
        height: 132,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      storyCount: 5,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-11-18T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        }
      ],
      stories: [
        {
          id: "skeleton--default",
          name: "Default",
          file: "src/skeleton/skeleton.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/skeleton-default.png",
              width: 268,
              height: 132,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "spinner-default",
      name: "Spinner",
      kind: "Feedback",
      picture: {
        url: "/pictures/spinner-default.png",
        width: 150,
        height: 80,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      storyCount: 3,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-11-18T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        }
      ],
      stories: [
        {
          id: "spinner--default",
          name: "Default",
          file: "src/spinner/spinner.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/spinner-default.png",
              width: 150,
              height: 80,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "avatar-default",
      name: "Avatar",
      kind: "Data display",
      picture: {
        url: "/pictures/avatar-default.png",
        width: 192,
        height: 88,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      storyCount: 6,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-11-18T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "avatar--default",
          name: "Default",
          file: "src/avatar/avatar.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/avatar-default.png",
              width: 192,
              height: 88,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/avatar-default--dark-d.png",
              width: 192,
              height: 88,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "avatargroup-stacked",
      name: "Avatar group",
      kind: "Data display",
      picture: {
        url: "/pictures/avatargroup-stacked.png",
        width: 192,
        height: 80,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      storyCount: 7,
      issueCount: 0,
      isInReview: true,
      changedAt: "2026-12-08T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "avatargroup--stacked",
          name: "Stacked",
          file: "src/avatargroup/avatargroup.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/avatargroup-stacked.png",
              width: 192,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/avatargroup-stacked--dark-d.png",
              width: 192,
              height: 80,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "card-elevated",
      name: "Card",
      kind: "Data display",
      picture: {
        url: "/pictures/card-elevated.png",
        width: 308,
        height: 218,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "ada",
        name: "Ada Kowalski",
        email: "ada@contoso.com"
      },
      storyCount: 8,
      issueCount: 1,
      isInReview: true,
      changedAt: "2026-12-17T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        },
        {
          id: "light-m",
          theme: "Light",
          width: 390,
          height: 844,
          storyCount: 287
        },
        {
          id: "light-t",
          theme: "Light",
          width: 820,
          height: 1180,
          storyCount: 181
        }
      ],
      stories: [
        {
          id: "card--elevated",
          name: "Elevated",
          file: "src/card/card.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/card-elevated.png",
              width: 308,
              height: 218,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/card-elevated--dark-d.png",
              width: 308,
              height: 218,
              scale: 2,
              background: "#292929"
            },
            "light-m": {
              url: "/pictures/card-elevated--light-m.png",
              width: 308,
              height: 218,
              scale: 2,
              background: "#ffffff"
            },
            "light-t": {
              url: "/pictures/card-elevated--light-t.png",
              width: 308,
              height: 218,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "card--filled",
          name: "Filled",
          file: "src/card/card.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/card-filled.png",
              width: 308,
              height: 218,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/card-filled--dark-d.png",
              width: 308,
              height: 218,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "card--link",
          name: "Link",
          file: "src/card/card.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/card-link.png",
              width: 328,
              height: 144,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "divider-default",
      name: "Divider",
      kind: "Data display",
      picture: {
        url: "/pictures/divider-default.png",
        width: 288,
        height: 124,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      storyCount: 3,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-10-14T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "divider--default",
          name: "Default",
          file: "src/divider/divider.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/divider-default.png",
              width: 288,
              height: 124,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/divider-default--dark-d.png",
              width: 288,
              height: 124,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "image-default",
      name: "Image",
      kind: "Data display",
      picture: {
        url: "/pictures/image-default.png",
        width: 268,
        height: 158,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "ada",
        name: "Ada Kowalski",
        email: "ada@contoso.com"
      },
      storyCount: 5,
      issueCount: 1,
      isInReview: false,
      changedAt: "2026-10-14T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "image--default",
          name: "Default",
          file: "src/image/image.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/image-default.png",
              width: 268,
              height: 158,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/image-default--dark-d.png",
              width: 268,
              height: 158,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "image--cover",
          name: "Cover",
          file: "src/image/image.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/image-cover.png",
              width: 288,
              height: 168,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "list-default",
      name: "List",
      kind: "Data display",
      picture: {
        url: "/pictures/list-default.png",
        width: 248,
        height: 179,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      storyCount: 15,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-12-10T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "list--default",
          name: "Default",
          file: "src/list/list.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/list-default.png",
              width: 248,
              height: 179,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/list-default--dark-d.png",
              width: 248,
              height: 179,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "persona-default",
      name: "Persona",
      kind: "Data display",
      picture: {
        url: "/pictures/persona-default.png",
        width: 185,
        height: 82,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "ada",
        name: "Ada Kowalski",
        email: "ada@contoso.com"
      },
      storyCount: 6,
      issueCount: 0,
      isInReview: false,
      changedAt: "2026-10-14T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "persona--default",
          name: "Default",
          file: "src/persona/persona.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/persona-default.png",
              width: 185,
              height: 82,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/persona-default--dark-d.png",
              width: 185,
              height: 82,
              scale: 2,
              background: "#292929"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "table-default",
      name: "Table",
      kind: "Data display",
      picture: {
        url: "/pictures/table-default.png",
        width: 428,
        height: 183,
        scale: 2,
        background: "#ffffff"
      },
      owner: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      storyCount: 23,
      issueCount: 3,
      isInReview: true,
      changedAt: "2026-12-15T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        },
        {
          id: "light-m",
          theme: "Light",
          width: 390,
          height: 844,
          storyCount: 287
        },
        {
          id: "dark-m",
          theme: "Dark",
          width: 390,
          height: 844,
          storyCount: 236
        },
        {
          id: "light-t",
          theme: "Light",
          width: 820,
          height: 1180,
          storyCount: 181
        },
        {
          id: "light-x",
          theme: "Light",
          width: 1920,
          height: 1080,
          storyCount: 118
        },
        {
          id: "hc-d",
          theme: "High contrast",
          width: 1280,
          height: 800,
          storyCount: 24
        }
      ],
      stories: [
        {
          id: "table--default",
          name: "Default",
          file: "src/table/table.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/table-default.png",
              width: 428,
              height: 183,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/table-default--dark-d.png",
              width: 428,
              height: 183,
              scale: 2,
              background: "#292929"
            },
            "light-m": {
              url: "/pictures/table-default--light-m.png",
              width: 390,
              height: 183,
              scale: 2,
              background: "#ffffff"
            },
            "dark-m": {
              url: "/pictures/table-default--dark-m.png",
              width: 390,
              height: 183,
              scale: 2,
              background: "#292929"
            },
            "light-t": {
              url: "/pictures/table-default--light-t.png",
              width: 428,
              height: 183,
              scale: 2,
              background: "#ffffff"
            },
            "light-x": {
              url: "/pictures/table-default--light-x.png",
              width: 428,
              height: 183,
              scale: 2,
              background: "#ffffff"
            },
            "hc-d": {
              url: "/pictures/table-default--hc-d.png",
              width: 428,
              height: 183,
              scale: 2,
              background: "#000000"
            }
          }
        },
        {
          id: "table--quiet",
          name: "Quiet",
          file: "src/table/table.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/table-quiet.png",
              width: 428,
              height: 183,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "table--actions",
          name: "Actions",
          file: "src/table/table.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/table-actions.png",
              width: 348,
              height: 183,
              scale: 2,
              background: "#ffffff"
            }
          }
        },
        {
          id: "table--wide",
          name: "Wide",
          file: "src/table/table.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/table-wide.png",
              width: 348,
              height: 183,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    },
    {
      id: "tree-nested",
      name: "Tree",
      kind: "Data display",
      picture: {
        url: "/pictures/tree-nested.png",
        width: 278,
        height: 148,
        scale: 2,
        background: "#ffffff"
      },
      owner: null,
      storyCount: 9,
      issueCount: 1,
      isInReview: false,
      changedAt: "2026-12-18T20:00:00.000Z",
      modes: [
        {
          id: "light-d",
          theme: "Light",
          width: 1280,
          height: 800,
          storyCount: 318
        },
        {
          id: "dark-d",
          theme: "Dark",
          width: 1280,
          height: 800,
          storyCount: 304
        }
      ],
      stories: [
        {
          id: "tree--nested",
          name: "Nested",
          file: "src/tree/tree.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/tree-nested.png",
              width: 278,
              height: 148,
              scale: 2,
              background: "#ffffff"
            },
            "dark-d": {
              url: "/pictures/tree-nested--dark-d.png",
              width: 278,
              height: 148,
              scale: 2,
              background: "#292929"
            }
          }
        },
        {
          id: "tree--actions",
          name: "Actions",
          file: "src/tree/tree.stories.tsx",
          pictures: {
            "light-d": {
              url: "/pictures/tree-actions.png",
              width: 298,
              height: 148,
              scale: 2,
              background: "#ffffff"
            }
          }
        }
      ],
      versions: []
    }
  ],
  problems: [
    {
      id: "contrast",
      title: "Text is too faint",
      level: "Serious",
      kind: "contrast",
      affects: "People with low vision, and anyone reading in bright light.",
      standard: "WCAG 1.4.3, level AA",
      need: "Needs 4.5:1 or more",
      url: "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html",
      isShared: true,
      colors: {
        now: {
          color: "#838383",
          label: "3.79:1"
        },
        fixed: {
          color: "#616161",
          label: "6.19:1"
        }
      },
      issues: [
        {
          id: "rating-count",
          storyId: "rating--count",
          story: "with a count",
          file: "src/rating/rating.stories.tsx",
          component: {
            id: "rating-default",
            name: "Rating",
            kind: "Inputs",
            picture: {
              url: "/pictures/rating-count.png",
              width: 278,
              height: 76,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "lydia",
              name: "Lydia Bauer",
              email: "lydia@contoso.com"
            }
          },
          rule: "color-contrast",
          html: "<span>1,284 ratings</span>",
          picture: {
            url: "/pictures/rating-count.png",
            width: 278,
            height: 76,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [174, 28, 79.3, 19],
              label: null
            }
          ],
          result: "3.79:1",
          fix: {
            file: "theme.ts",
            remove: "quietText: '#838383',",
            add: "quietText: '#616161',",
            result: "6.19:1",
            picture: {
              url: "/pictures/rating-count--fix.png",
              width: 278,
              height: 76,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [174, 28, 79.3, 19],
                label: null
              }
            ],
            isVisible: true
          }
        },
        {
          id: "table-quiet",
          storyId: "table--quiet",
          story: "with dates",
          file: "src/table/table.stories.tsx",
          component: {
            id: "table-default",
            name: "Table",
            kind: "Data display",
            picture: {
              url: "/pictures/table-quiet.png",
              width: 428,
              height: 183,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "lydia",
              name: "Lydia Bauer",
              email: "lydia@contoso.com"
            }
          },
          rule: "color-contrast",
          html: "<td>7h ago</td>",
          picture: {
            url: "/pictures/table-quiet.png",
            width: 428,
            height: 183,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [285.3, 63.5, 42.9, 19],
              label: null
            },
            {
              box: [285.3, 97.5, 58.8, 19],
              label: null
            },
            {
              box: [285.3, 131.5, 50.7, 19],
              label: null
            }
          ],
          result: "3.79:1",
          fix: {
            file: "theme.ts",
            remove: "quietText: '#838383',",
            add: "quietText: '#616161',",
            result: "6.19:1",
            picture: {
              url: "/pictures/table-quiet--fix.png",
              width: 428,
              height: 183,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [285.3, 63.5, 42.9, 19],
                label: null
              },
              {
                box: [285.3, 97.5, 58.8, 19],
                label: null
              },
              {
                box: [285.3, 131.5, 50.7, 19],
                label: null
              }
            ],
            isVisible: true
          }
        },
        {
          id: "carousel-caption",
          storyId: "carousel--caption",
          story: "with a caption",
          file: "src/carousel/carousel.stories.tsx",
          component: {
            id: "carousel-default",
            name: "Carousel",
            kind: "Navigation",
            picture: {
              url: "/pictures/carousel-caption.png",
              width: 268,
              height: 186,
              scale: 2,
              background: "#ffffff"
            },
            owner: null
          },
          rule: "color-contrast",
          html: "<span>North ridge, early morning</span>",
          picture: {
            url: "/pictures/carousel-caption.png",
            width: 268,
            height: 186,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [24, 142, 164.9, 19],
              label: null
            }
          ],
          result: "3.79:1",
          fix: {
            file: "theme.ts",
            remove: "quietText: '#838383',",
            add: "quietText: '#616161',",
            result: "6.19:1",
            picture: {
              url: "/pictures/carousel-caption--fix.png",
              width: 268,
              height: 186,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [24, 142, 164.9, 19],
                label: null
              }
            ],
            isVisible: true
          }
        },
        {
          id: "drawer-hint",
          storyId: "drawer--hint",
          story: "with a hint",
          file: "src/drawer/drawer.stories.tsx",
          component: {
            id: "drawer-wide",
            name: "Drawer",
            kind: "Overlays",
            picture: {
              url: "/pictures/drawer-hint.png",
              width: 348,
              height: 222,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "kat",
              name: "Kat Larsson",
              email: "kat@contoso.com"
            }
          },
          rule: "color-contrast",
          html: "<span>Everyone in Design can see this.</span>",
          picture: {
            url: "/pictures/drawer-hint.png",
            width: 348,
            height: 222,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [48, 158, 168.4, 16],
              label: null
            }
          ],
          result: "3.79:1",
          fix: {
            file: "theme.ts",
            remove: "quietText: '#838383',",
            add: "quietText: '#616161',",
            result: "6.19:1",
            picture: {
              url: "/pictures/drawer-hint--fix.png",
              width: 348,
              height: 222,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [48, 158, 168.4, 16],
                label: null
              }
            ],
            isVisible: true
          }
        },
        {
          id: "button-form",
          storyId: "button--form",
          story: "in a form",
          file: "src/button/button.stories.tsx",
          component: {
            id: "button-primary",
            name: "Button",
            kind: "Actions",
            picture: {
              url: "/pictures/button-form.png",
              width: 410,
              height: 124,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "ada",
              name: "Ada Kowalski",
              email: "ada@contoso.com"
            }
          },
          rule: "color-contrast",
          html: '<button type="button">Save draft</button>',
          picture: {
            url: "/pictures/button-form.png",
            width: 410,
            height: 124,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [281, 52, 64.3, 19],
              label: null
            }
          ],
          result: "3.79:1",
          fix: {
            file: "theme.ts",
            remove: "quietText: '#838383',",
            add: "quietText: '#616161',",
            result: "6.19:1",
            picture: {
              url: "/pictures/button-form--fix.png",
              width: 410,
              height: 124,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [281, 52, 64.3, 19],
                label: null
              }
            ],
            isVisible: true
          }
        }
      ]
    },
    {
      id: "name",
      title: "Control has no name",
      level: "Critical",
      kind: "speech",
      affects: "People using a screen reader. They can’t tell what it’s for.",
      standard: "WCAG 4.1.2, level A",
      need: "Needs a name that says what it does",
      url: "https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html",
      isShared: false,
      colors: null,
      issues: [
        {
          id: "slider-default",
          storyId: "slider--default",
          story: "default",
          file: "src/slider/slider.stories.tsx",
          component: {
            id: "slider-default",
            name: "Slider",
            kind: "Inputs",
            picture: {
              url: "/pictures/slider-default.png",
              width: 248,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            owner: null
          },
          rule: "label",
          html: '<input id="slider-_r_1_" aria-orientation="horizontal" type="range" value="50">',
          picture: {
            url: "/pictures/slider-default.png",
            width: 248,
            height: 80,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [24, 30, 200, 20],
              label: null
            }
          ],
          result: "Slider, 50",
          fix: {
            file: "slider/slider.tsx",
            remove: "<Slider defaultValue={50} />",
            add: '<Slider aria-label="Volume" defaultValue={50} />',
            result: "Volume, slider, 50",
            picture: {
              url: "/pictures/slider-default--fix.png",
              width: 248,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [24, 30, 200, 20],
                label: null
              }
            ],
            isVisible: false
          }
        },
        {
          id: "select-default",
          storyId: "select--default",
          story: "default",
          file: "src/select/select.stories.tsx",
          component: {
            id: "select-default",
            name: "Select",
            kind: "Inputs",
            picture: {
              url: "/pictures/select-default.png",
              width: 248,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "daisy",
              name: "Daisy Phillips",
              email: "daisy@contoso.com"
            }
          },
          rule: "select-name",
          html: "<select>",
          picture: {
            url: "/pictures/select-default.png",
            width: 248,
            height: 80,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [24, 24, 200, 32],
              label: null
            }
          ],
          result: "Combo box, Pacific Time",
          fix: {
            file: "select/select.tsx",
            remove: "<Select>",
            add: '<Select aria-label="Time zone">',
            result: "Time zone, combo box, Pacific Time",
            picture: {
              url: "/pictures/select-default--fix.png",
              width: 248,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [24, 24, 200, 32],
                label: null
              }
            ],
            isVisible: false
          }
        }
      ]
    },
    {
      id: "alt",
      title: "Picture has no description",
      level: "Critical",
      kind: "speech",
      affects: "People using a screen reader. They never learn what it shows.",
      standard: "WCAG 1.1.1, level A",
      need: "Needs a short description",
      url: "https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html",
      isShared: false,
      colors: null,
      issues: [
        {
          id: "image-cover",
          storyId: "image--cover",
          story: "cover",
          file: "src/image/image.stories.tsx",
          component: {
            id: "image-default",
            name: "Image",
            kind: "Data display",
            picture: {
              url: "/pictures/image-cover.png",
              width: 288,
              height: 168,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "ada",
              name: "Ada Kowalski",
              email: "ada@contoso.com"
            }
          },
          rule: "image-alt",
          html: '<img width="240" src="data:image/svg+xml,%...">',
          picture: {
            url: "/pictures/image-cover.png",
            width: 288,
            height: 168,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [24, 24, 240, 120],
              label: null
            }
          ],
          result: "Unlabeled image",
          fix: {
            file: "image/image.tsx",
            remove: "<Image src={cover} />",
            add: '<Image src={cover} alt="Hills at sunset" />',
            result: "Hills at sunset, image",
            picture: {
              url: "/pictures/image-cover--fix.png",
              width: 288,
              height: 168,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [24, 24, 240, 120],
                label: null
              }
            ],
            isVisible: false
          }
        },
        {
          id: "carousel-photos",
          storyId: "carousel--photos",
          story: "photos",
          file: "src/carousel/carousel.stories.tsx",
          component: {
            id: "carousel-default",
            name: "Carousel",
            kind: "Navigation",
            picture: {
              url: "/pictures/carousel-photos.png",
              width: 268,
              height: 158,
              scale: 2,
              background: "#ffffff"
            },
            owner: null
          },
          rule: "image-alt",
          html: '<img width="220" src="data:image/svg+xml,%...">',
          picture: {
            url: "/pictures/carousel-photos.png",
            width: 268,
            height: 158,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [24, 24, 220, 110],
              label: null
            }
          ],
          result: "Unlabeled image",
          fix: {
            file: "carousel/photos.tsx",
            remove: "<Image src={photo.src} />",
            add: "<Image src={photo.src} alt={photo.caption} />",
            result: "Snowy ridge on a clear morning, image",
            picture: {
              url: "/pictures/carousel-photos--fix.png",
              width: 268,
              height: 158,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [24, 24, 220, 110],
                label: null
              }
            ],
            isVisible: false
          }
        }
      ]
    },
    {
      id: "size",
      title: "Too small to tap",
      level: "Serious",
      kind: "size",
      affects: "People with an unsteady hand, and anyone on a phone.",
      standard: "WCAG 2.5.8, level AA",
      need: "Needs 24 × 24 or more",
      url: "https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html",
      isShared: false,
      colors: null,
      issues: [
        {
          id: "table-actions",
          storyId: "table--actions",
          story: "with actions",
          file: "src/table/table.stories.tsx",
          component: {
            id: "table-default",
            name: "Table",
            kind: "Data display",
            picture: {
              url: "/pictures/table-actions.png",
              width: 348,
              height: 183,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "lydia",
              name: "Lydia Bauer",
              email: "lydia@contoso.com"
            }
          },
          rule: "target-size",
          html: '<button aria-label="Rename">',
          picture: {
            url: "/pictures/table-actions.png",
            width: 348,
            height: 183,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [182, 65.5, 16, 16],
              label: null
            },
            {
              box: [199, 65.5, 16, 16],
              label: null
            },
            {
              box: [182, 99.5, 16, 16],
              label: null
            },
            {
              box: [199, 99.5, 16, 16],
              label: null
            },
            {
              box: [182, 133.5, 16, 16],
              label: null
            },
            {
              box: [199, 133.5, 16, 16],
              label: null
            }
          ],
          result: "16 × 16",
          fix: {
            file: "table/row-actions.css",
            remove: "width: 16px; height: 16px;",
            add: "width: 24px; height: 24px;",
            result: "24 × 24",
            picture: {
              url: "/pictures/table-actions--fix.png",
              width: 348,
              height: 183,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [182, 61.5, 24, 24],
                label: null
              },
              {
                box: [210, 61.5, 24, 24],
                label: null
              },
              {
                box: [182, 95.5, 24, 24],
                label: null
              },
              {
                box: [210, 95.5, 24, 24],
                label: null
              },
              {
                box: [182, 129.5, 24, 24],
                label: null
              },
              {
                box: [210, 129.5, 24, 24],
                label: null
              }
            ],
            isVisible: true
          }
        },
        {
          id: "tree-actions",
          storyId: "tree--actions",
          story: "with actions",
          file: "src/tree/tree.stories.tsx",
          component: {
            id: "tree-nested",
            name: "Tree",
            kind: "Data display",
            picture: {
              url: "/pictures/tree-actions.png",
              width: 298,
              height: 148,
              scale: 2,
              background: "#ffffff"
            },
            owner: null
          },
          rule: "target-size",
          html: '<button aria-label="Rename">',
          picture: {
            url: "/pictures/tree-actions.png",
            width: 298,
            height: 148,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [229, 66, 16, 16],
              label: null
            },
            {
              box: [246, 66, 16, 16],
              label: null
            },
            {
              box: [229, 100, 16, 16],
              label: null
            },
            {
              box: [246, 100, 16, 16],
              label: null
            }
          ],
          result: "16 × 16",
          fix: {
            file: "tree/row-actions.css",
            remove: "width: 16px; height: 16px;",
            add: "width: 24px; height: 24px;",
            result: "24 × 24",
            picture: {
              url: "/pictures/tree-actions--fix.png",
              width: 298,
              height: 148,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [210, 62, 24, 24],
                label: null
              },
              {
                box: [238, 62, 24, 24],
                label: null
              },
              {
                box: [210, 96, 24, 24],
                label: null
              },
              {
                box: [238, 96, 24, 24],
                label: null
              }
            ],
            isVisible: true
          }
        },
        {
          id: "carousel-dots",
          storyId: "carousel--dots",
          story: "dots",
          file: "src/carousel/carousel.stories.tsx",
          component: {
            id: "carousel-default",
            name: "Carousel",
            kind: "Navigation",
            picture: {
              url: "/pictures/carousel-dots.png",
              width: 268,
              height: 176,
              scale: 2,
              background: "#ffffff"
            },
            owner: null
          },
          rule: "target-size",
          html: '<button aria-label="Show picture 1"><span></span></button>',
          picture: {
            url: "/pictures/carousel-dots.png",
            width: 268,
            height: 176,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [109, 144, 8, 8],
              label: null
            },
            {
              box: [123, 144, 8, 8],
              label: null
            },
            {
              box: [137, 144, 8, 8],
              label: null
            },
            {
              box: [151, 144, 8, 8],
              label: null
            }
          ],
          result: "8 × 8",
          fix: {
            file: "carousel/dots.css",
            remove: "width: 8px; height: 8px;",
            add: "width: 24px; height: 24px;",
            result: "24 × 24",
            picture: {
              url: "/pictures/carousel-dots--fix.png",
              width: 268,
              height: 192,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [86, 144, 24, 24],
                label: null
              },
              {
                box: [110, 144, 24, 24],
                label: null
              },
              {
                box: [134, 144, 24, 24],
                label: null
              },
              {
                box: [158, 144, 24, 24],
                label: null
              }
            ],
            isVisible: true
          }
        }
      ]
    },
    {
      id: "scroll",
      title: "Can’t scroll with a keyboard",
      level: "Serious",
      kind: "keys",
      affects: "People who don’t use a mouse. Whatever is off the edge stays hidden.",
      standard: "WCAG 2.1.1, level A",
      need: "Needs to be reachable with Tab",
      url: "https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html",
      isShared: false,
      colors: null,
      issues: [
        {
          id: "table-wide",
          storyId: "table--wide",
          story: "wide",
          file: "src/table/table.stories.tsx",
          component: {
            id: "table-default",
            name: "Table",
            kind: "Data display",
            picture: {
              url: "/pictures/table-wide.png",
              width: 348,
              height: 183,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "lydia",
              name: "Lydia Bauer",
              email: "lydia@contoso.com"
            }
          },
          rule: "scrollable-region-focusable",
          html: "<div>",
          picture: {
            url: "/pictures/table-wide.png",
            width: 348,
            height: 183,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [24, 24, 300, 135],
              label: null
            }
          ],
          result: "Tab skips it",
          fix: {
            file: "table/table.tsx",
            remove: "<div className={s.scroller}>",
            add: '<div className={s.scroller} tabIndex={0} role="region" aria-label="Files">',
            result: "Tab stops here, then arrows scroll",
            picture: {
              url: "/pictures/table-wide--fix.png",
              width: 348,
              height: 183,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [24, 24, 300, 135],
                label: null
              }
            ],
            isVisible: false
          }
        },
        {
          id: "carousel-strip",
          storyId: "carousel--strip",
          story: "strip",
          file: "src/carousel/carousel.stories.tsx",
          component: {
            id: "carousel-default",
            name: "Carousel",
            kind: "Navigation",
            picture: {
              url: "/pictures/carousel-strip.png",
              width: 308,
              height: 123,
              scale: 2,
              background: "#ffffff"
            },
            owner: null
          },
          rule: "scrollable-region-focusable",
          html: "<div>",
          picture: {
            url: "/pictures/carousel-strip.png",
            width: 308,
            height: 123,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [24, 24, 260, 75],
              label: null
            }
          ],
          result: "Tab skips it",
          fix: {
            file: "carousel/strip.tsx",
            remove: "<div className={s.strip}>",
            add: '<div className={s.strip} tabIndex={0} role="region" aria-label="Photos">',
            result: "Tab stops here, then arrows scroll",
            picture: {
              url: "/pictures/carousel-strip--fix.png",
              width: 308,
              height: 123,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [24, 24, 260, 75],
                label: null
              }
            ],
            isVisible: false
          }
        }
      ]
    },
    {
      id: "link",
      title: "Link looks like plain text",
      level: "Serious",
      kind: "link",
      affects: "People who can’t tell the two colors apart.",
      standard: "WCAG 1.4.1, level A",
      need: "Needs more than color",
      url: "https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html",
      isShared: false,
      colors: null,
      issues: [
        {
          id: "card-link",
          storyId: "card--link",
          story: "with a link",
          file: "src/card/card.stories.tsx",
          component: {
            id: "card-elevated",
            name: "Card",
            kind: "Data display",
            picture: {
              url: "/pictures/card-link.png",
              width: 328,
              height: 144,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "ada",
              name: "Ada Kowalski",
              email: "ada@contoso.com"
            }
          },
          rule: "link-in-text-block",
          html: '<a href="#" tabindex="0">',
          picture: {
            url: "/pictures/card-link.png",
            width: 328,
            height: 144,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [195.4, 68, 45.1, 19],
              label: null
            },
            {
              box: [36, 88, 52.5, 19],
              label: null
            }
          ],
          result: "Color only",
          fix: {
            file: "card/card.stories.tsx",
            remove: '<Link href="/holidays">',
            add: '<Link inline href="/holidays">',
            result: "Underlined",
            picture: {
              url: "/pictures/card-link--fix.png",
              width: 328,
              height: 144,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [195.4, 68, 45.1, 19],
                label: null
              },
              {
                box: [36, 88, 52.5, 19],
                label: null
              }
            ],
            isVisible: true
          }
        },
        {
          id: "link-inline",
          storyId: "link--inline",
          story: "in a sentence",
          file: "src/link/link.stories.tsx",
          component: {
            id: "link-default",
            name: "Link",
            kind: "Navigation",
            picture: {
              url: "/pictures/link-inline.png",
              width: 327,
              height: 67,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "lydia",
              name: "Lydia Bauer",
              email: "lydia@contoso.com"
            }
          },
          rule: "link-in-text-block",
          html: '<a href="#" tabindex="0">',
          picture: {
            url: "/pictures/link-inline.png",
            width: 327,
            height: 67,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [82.3, 24, 109.3, 19],
              label: null
            }
          ],
          result: "Color only",
          fix: {
            file: "link/link.stories.tsx",
            remove: '<Link href="/privacy">',
            add: '<Link inline href="/privacy">',
            result: "Underlined",
            picture: {
              url: "/pictures/link-inline--fix.png",
              width: 327,
              height: 68,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [82.3, 24, 109.3, 19],
                label: null
              }
            ],
            isVisible: true
          }
        }
      ]
    },
    {
      id: "order",
      title: "Focus jumps around",
      level: "Serious",
      kind: "order",
      affects: "People using a keyboard. The button comes before the form it sends.",
      standard: "WCAG 2.4.3, level A",
      need: "Needs to follow the page",
      url: "https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html",
      isShared: false,
      colors: null,
      issues: [
        {
          id: "field-order",
          storyId: "field--order",
          story: "sign-up",
          file: "src/field/field.stories.tsx",
          component: {
            id: "field-default",
            name: "Field",
            kind: "Inputs",
            picture: {
              url: "/pictures/field-order.png",
              width: 288,
              height: 220,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "daisy",
              name: "Daisy Phillips",
              email: "daisy@contoso.com"
            }
          },
          rule: "tabindex",
          html: '<button type="button" tabindex="1">',
          picture: {
            url: "/pictures/field-order.png",
            width: 288,
            height: 220,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [24, 164, 112.2, 32],
              label: "1"
            },
            {
              box: [24, 50, 240, 32],
              label: "2"
            },
            {
              box: [24, 120, 240, 32],
              label: "3"
            }
          ],
          result: "Join the team, Name, Work email",
          fix: {
            file: "field/sign-up.tsx",
            remove: '<Button appearance="primary" tabIndex={1}>',
            add: '<Button appearance="primary">',
            result: "Name, Work email, Join the team",
            picture: {
              url: "/pictures/field-order--fix.png",
              width: 288,
              height: 220,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [24, 50, 240, 32],
                label: "1"
              },
              {
                box: [24, 120, 240, 32],
                label: "2"
              },
              {
                box: [24, 164, 112.2, 32],
                label: "3"
              }
            ],
            isVisible: false
          }
        }
      ]
    },
    {
      id: "busy",
      title: "Loading isn’t announced",
      level: "Serious",
      kind: "speech",
      affects: "People using a screen reader. They aren’t told that it’s saving.",
      standard: "WCAG 1.1.1, level A",
      need: "Needs to say what is loading",
      url: "https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html",
      isShared: false,
      colors: null,
      issues: [
        {
          id: "button-loading",
          storyId: "button--loading",
          story: "loading",
          file: "src/button/button.stories.tsx",
          component: {
            id: "button-primary",
            name: "Button",
            kind: "Actions",
            picture: {
              url: "/pictures/button-loading.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "ada",
              name: "Ada Kowalski",
              email: "ada@contoso.com"
            }
          },
          rule: "aria-progressbar-name",
          html: '<div role="progressbar"><span><span></span></span></div>',
          picture: {
            url: "/pictures/button-loading.png",
            width: 144,
            height: 80,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [37.8, 30, 20, 20],
              label: null
            }
          ],
          result: "Progress bar, busy",
          fix: {
            file: "button/button.tsx",
            remove: '<Spinner size="tiny" />',
            add: '<Spinner size="tiny" aria-label="Saving" />',
            result: "Saving, progress bar, busy",
            picture: {
              url: "/pictures/button-loading--fix.png",
              width: 144,
              height: 80,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [37.8, 30, 20, 20],
                label: null
              }
            ],
            isVisible: false
          }
        }
      ]
    },
    {
      id: "heading",
      title: "Heading level is skipped",
      level: "Moderate",
      kind: "heading",
      affects: "People who move from heading to heading. It sounds like a part is missing.",
      standard: "WCAG 1.3.1, level A",
      need: "Needs to go down one level at a time",
      url: "https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html",
      isShared: false,
      colors: null,
      issues: [
        {
          id: "drawer-sections",
          storyId: "drawer--sections",
          story: "with sections",
          file: "src/drawer/drawer.stories.tsx",
          component: {
            id: "drawer-wide",
            name: "Drawer",
            kind: "Overlays",
            picture: {
              url: "/pictures/drawer-sections.png",
              width: 348,
              height: 224,
              scale: 2,
              background: "#ffffff"
            },
            owner: {
              id: "kat",
              name: "Kat Larsson",
              email: "kat@contoso.com"
            }
          },
          rule: "heading-order",
          html: "<h4>Sharing</h4>",
          picture: {
            url: "/pictures/drawer-sections.png",
            width: 348,
            height: 224,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [48, 48, 252, 28],
              label: "H2"
            },
            {
              box: [48, 124, 252, 20],
              label: "H4"
            }
          ],
          result: "Level 2, then 4",
          fix: {
            file: "drawer/drawer.tsx",
            remove: "<h4>Sharing</h4>",
            add: "<h3>Sharing</h3>",
            result: "Level 2, then 3",
            picture: {
              url: "/pictures/drawer-sections--fix.png",
              width: 348,
              height: 224,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [48, 48, 252, 28],
                label: "H2"
              },
              {
                box: [48, 124, 252, 20],
                label: "H3"
              }
            ],
            isVisible: false
          }
        },
        {
          id: "accordion-headings",
          storyId: "accordion--headings",
          story: "with a title",
          file: "src/accordion/accordion.stories.tsx",
          component: {
            id: "accordion-open",
            name: "Accordion",
            kind: "Navigation",
            picture: {
              url: "/pictures/accordion-headings.png",
              width: 328,
              height: 172,
              scale: 2,
              background: "#ffffff"
            },
            owner: null
          },
          rule: "heading-order",
          html: "<h4>",
          picture: {
            url: "/pictures/accordion-headings.png",
            width: 328,
            height: 172,
            scale: 2,
            background: "#ffffff"
          },
          rings: [
            {
              box: [24, 24, 280, 28],
              label: "H2"
            },
            {
              box: [24, 60, 280, 44],
              label: "H4"
            },
            {
              box: [24, 104, 280, 44],
              label: "H4"
            }
          ],
          result: "Level 2, then 4",
          fix: {
            file: "accordion/help.tsx",
            remove: '<AccordionHeader as="h4">',
            add: '<AccordionHeader as="h3">',
            result: "Level 2, then 3",
            picture: {
              url: "/pictures/accordion-headings--fix.png",
              width: 328,
              height: 172,
              scale: 2,
              background: "#ffffff"
            },
            rings: [
              {
                box: [24, 24, 280, 28],
                label: "H2"
              },
              {
                box: [24, 60, 280, 44],
                label: "H3"
              },
              {
                box: [24, 104, 280, 44],
                label: "H3"
              }
            ],
            isVisible: false
          }
        }
      ]
    }
  ],
  featuredIssueIds: ["table-quiet", "carousel-caption", "rating-count", "drawer-hint"],
  openByWeek: [
    {
      week: "2026-10-26T20:00:00.000Z",
      count: 60
    },
    {
      week: "2026-11-02T20:00:00.000Z",
      count: 58
    },
    {
      week: "2026-11-09T20:00:00.000Z",
      count: 52
    },
    {
      week: "2026-11-16T20:00:00.000Z",
      count: 47
    },
    {
      week: "2026-11-23T20:00:00.000Z",
      count: 41
    },
    {
      week: "2026-11-30T20:00:00.000Z",
      count: 35
    },
    {
      week: "2026-12-07T20:00:00.000Z",
      count: 28
    },
    {
      week: "2026-12-14T20:00:00.000Z",
      count: 20
    }
  ],
  team: [
    {
      person: {
        id: "ada",
        name: "Ada Kowalski",
        email: "ada@contoso.com"
      },
      components: [
        "button-primary",
        "compound-default",
        "menubutton-default",
        "splitbutton-default",
        "togglebutton-default",
        "card-elevated",
        "image-default",
        "persona-default"
      ],
      minutesPerReview: 12
    },
    {
      person: {
        id: "kat",
        name: "Kat Larsson",
        email: "kat@contoso.com"
      },
      components: ["dialog-default", "drawer-wide", "popover-open", "toast-success"],
      minutesPerReview: 31
    },
    {
      person: {
        id: "mona",
        name: "Mona Kane",
        email: "mona@contoso.com"
      },
      components: [
        "dropdown-open",
        "switch-checked",
        "breadcrumb-default",
        "nav-default",
        "tabs-vertical",
        "menu-context",
        "teaching-default",
        "tooltip-bottom"
      ],
      minutesPerReview: 15
    },
    {
      person: {
        id: "daisy",
        name: "Daisy Phillips",
        email: "daisy@contoso.com"
      },
      components: [
        "checkbox-checked",
        "combobox-default",
        "field-default",
        "input-default",
        "radio-default",
        "searchbox-default",
        "select-default",
        "textarea-default"
      ],
      minutesPerReview: 17
    },
    {
      person: {
        id: "robert",
        name: "Robert Tolbert",
        email: "robert@contoso.com"
      },
      components: [
        "badge-danger",
        "counterbadge-default",
        "messagebar-default",
        "progressbar-default",
        "skeleton-default",
        "spinner-default",
        "avatar-default",
        "avatargroup-stacked",
        "divider-default"
      ],
      minutesPerReview: 22
    },
    {
      person: {
        id: "lydia",
        name: "Lydia Bauer",
        email: "lydia@contoso.com"
      },
      components: ["rating-default", "link-default", "infolabel-default", "list-default", "table-default"],
      minutesPerReview: 19
    }
  ],
  rules: {
    "aria-allowed-attr": {
      title: "ARIA attributes fit the element’s role",
      criterion: "4.1.2",
      level: "A",
      elementCount: 6
    },
    "aria-hidden-focus": {
      title: "Focus skips hidden content",
      criterion: "4.1.2",
      level: "A",
      elementCount: 1
    },
    "aria-roles": {
      title: "Roles exist",
      criterion: "4.1.2",
      level: "A",
      elementCount: 3
    },
    "aria-valid-attr": {
      title: "ARIA attributes exist",
      criterion: "4.1.2",
      level: "A",
      elementCount: 6
    },
    "aria-valid-attr-value": {
      title: "ARIA attributes have valid values",
      criterion: "4.1.2",
      level: "A",
      elementCount: 6
    },
    "button-name": {
      title: "Buttons have a name",
      criterion: "4.1.2",
      level: "A",
      elementCount: 2
    },
    "color-contrast": {
      title: "Text stands out from its background",
      criterion: "1.4.3",
      level: "AA",
      elementCount: 5
    },
    "duplicate-id-aria": {
      title: "IDs used for labels are unique",
      criterion: "4.1.2",
      level: "A",
      elementCount: 2
    },
    label: {
      title: "Inputs have a label",
      criterion: "4.1.2",
      level: "A",
      elementCount: 1
    },
    "nested-interactive": {
      title: "Controls aren’t inside each other",
      criterion: "4.1.2",
      level: "A",
      elementCount: 2
    },
    "presentation-role-conflict": {
      title: "Decorative elements stay out of the way",
      criterion: null,
      level: null,
      elementCount: 1
    },
    "scrollable-region-focusable": {
      title: "Scrolling works with a keyboard",
      criterion: "2.1.1",
      level: "A",
      elementCount: 1
    },
    "svg-img-alt": {
      title: "Icons have a description",
      criterion: "1.1.1",
      level: "A",
      elementCount: 2
    },
    tabindex: {
      title: "Focus moves in the order of the page",
      criterion: null,
      level: null,
      elementCount: 4
    }
  }
}

export default data
