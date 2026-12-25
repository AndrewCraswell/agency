import type { Collaboration } from "./fixtures.ts"

const collaboration: Collaboration = {
  people: [
    {
      id: "ada",
      name: "Ada Kowalski",
      email: "ada@contoso.com",
      job: "Design engineer",
      group: "Design systems",
      owns: ["Button", "Compound button", "Menu button", "Split button", "Toggle button", "Card", "Image", "Persona"],
      canOpenProject: true
    },
    {
      id: "kat",
      name: "Kat Larsson",
      email: "kat@contoso.com",
      job: "Design engineer",
      group: "Design systems",
      owns: ["Dialog", "Drawer", "Popover", "Toast"],
      canOpenProject: true
    },
    {
      id: "mona",
      name: "Mona Kane",
      email: "mona@contoso.com",
      job: "Staff engineer",
      group: "Design systems",
      owns: ["Dropdown", "Switch", "Breadcrumb", "Nav", "Tabs", "Menu", "Teaching popover", "Tooltip"],
      canOpenProject: true
    },
    {
      id: "daisy",
      name: "Daisy Phillips",
      email: "daisy@contoso.com",
      job: "Engineer",
      group: "Design systems",
      owns: ["Checkbox", "Combobox", "Field", "Input", "Radio group", "Search box", "Select", "Textarea"],
      canOpenProject: true
    },
    {
      id: "robert",
      name: "Robert Tolbert",
      email: "robert@contoso.com",
      job: "Engineer",
      group: "Design systems",
      owns: ["Badge", "Counter badge", "Message bar", "Progress bar", "Skeleton", "Spinner", "Avatar", "Divider"],
      canOpenProject: true
    },
    {
      id: "lydia",
      name: "Lydia Bauer",
      email: "lydia@contoso.com",
      job: "Design lead",
      group: "Design systems",
      owns: ["Rating", "Link", "Info label", "Avatar group", "List", "Table"],
      canOpenProject: true
    },
    {
      id: "daniela",
      name: "Daniela Mandera",
      email: "daniela.mandera@contoso.com",
      job: "Product designer",
      group: "Contoso Web",
      owns: [],
      canOpenProject: true
    },
    {
      id: "daniel",
      name: "Daniel Rivera",
      email: "daniel.rivera@contoso.com",
      job: "Engineer",
      group: "Contoso Web",
      owns: [],
      canOpenProject: true
    },
    {
      id: "daniel2",
      name: "Daniel Rivera",
      email: "daniel.rivera2@contoso.com",
      job: "Marketing manager",
      group: "Contoso Mobile",
      owns: [],
      canOpenProject: false
    },
    {
      id: "danika",
      name: "Danika Osei",
      email: "danika.osei@contoso.com",
      job: "Accessibility lead",
      group: "Accessibility crew",
      owns: [],
      canOpenProject: true
    },
    {
      id: "elvia",
      name: "Elvia Atkins",
      email: "elvia.atkins@contoso.com",
      job: "Design director",
      group: "Contoso Web",
      owns: [],
      canOpenProject: true
    },
    {
      id: "erik",
      name: "Erik Nason",
      email: "erik.nason@contoso.com",
      job: "Engineer",
      group: "Contoso Web",
      owns: [],
      canOpenProject: true
    },
    {
      id: "isaac",
      name: "Isaac Fielder",
      email: "isaac.fielder@contoso.com",
      job: "Engineer",
      group: "Contoso Mobile",
      owns: [],
      canOpenProject: false
    },
    {
      id: "johnie",
      name: "Johnie McConnell",
      email: "johnie.mcconnell@contoso.com",
      job: "Product manager",
      group: "Contoso Web",
      owns: [],
      canOpenProject: true
    },
    {
      id: "celeste",
      name: "Celeste Burton",
      email: "celeste.burton@contoso.com",
      job: "Engineer",
      group: "Accessibility crew",
      owns: [],
      canOpenProject: true
    },
    {
      id: "carlos",
      name: "Carlos Slattery",
      email: "carlos.slattery@contoso.com",
      job: "Researcher",
      group: "Contoso Web",
      owns: [],
      canOpenProject: true
    },
    {
      id: "tim",
      name: "Tim Deboer",
      email: "tim.deboer@contoso.com",
      job: "Engineer",
      group: "Contoso Web",
      owns: [],
      canOpenProject: true
    },
    {
      id: "wanda",
      name: "Wanda Howard",
      email: "wanda.howard@contoso.com",
      job: "Writer",
      group: "Contoso Web",
      owns: [],
      canOpenProject: true
    }
  ],
  groups: [
    {
      id: "design-systems",
      name: "Design systems",
      memberCount: 6,
      members: [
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
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com"
        }
      ]
    },
    {
      id: "accessibility-crew",
      name: "Accessibility crew",
      memberCount: 9,
      members: [
        {
          id: "danika",
          name: "Danika Osei",
          email: "danika.osei@contoso.com"
        },
        {
          id: "celeste",
          name: "Celeste Burton",
          email: "celeste.burton@contoso.com"
        }
      ]
    },
    {
      id: "contoso-web",
      name: "Contoso Web",
      memberCount: 48,
      members: [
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
          id: "johnie",
          name: "Johnie McConnell",
          email: "johnie.mcconnell@contoso.com"
        },
        {
          id: "carlos",
          name: "Carlos Slattery",
          email: "carlos.slattery@contoso.com"
        },
        {
          id: "tim",
          name: "Tim Deboer",
          email: "tim.deboer@contoso.com"
        },
        {
          id: "wanda",
          name: "Wanda Howard",
          email: "wanda.howard@contoso.com"
        }
      ]
    }
  ],
  parts: {
    "dropdown--open": [
      {
        name: "Dropdown field",
        box: [24, 24, 250, 32]
      },
      {
        name: "Option list",
        box: [24, 58, 250, 142]
      },
      {
        name: "Engineering option",
        box: [28, 95, 242, 34]
      },
      {
        name: "Research option",
        box: [28, 129, 242, 34]
      }
    ],
    "dialog--default": [
      {
        name: "Dialog",
        box: [24, 24, 440, 170]
      },
      {
        name: "Title",
        box: [49, 52, 124, 24]
      },
      {
        name: "Text",
        box: [49, 92, 384, 40]
      },
      {
        name: "Cancel button",
        box: [229, 137, 96, 32]
      },
      {
        name: "Submit form button",
        box: [333, 137, 106, 32]
      },
      {
        name: "Close button",
        box: [409, 53, 28, 24]
      }
    ],
    "button--form": [
      {
        name: "Send button",
        box: [48, 46, 32, 32]
      },
      {
        name: "Notify me switch",
        box: [116, 46, 116, 32]
      },
      {
        name: "Save draft button",
        box: [265, 46, 96, 32]
      }
    ],
    "checkbox--checked": [
      {
        name: "Email me a copy",
        box: [30, 28, 134, 24]
      },
      {
        name: "Tell my manager",
        box: [30, 60, 134, 24]
      }
    ],
    "tabs--vertical": [
      {
        name: "Overview tab",
        box: [20, 26, 100, 30]
      },
      {
        name: "Activity tab",
        box: [20, 58, 100, 30]
      },
      {
        name: "Files tab",
        box: [20, 90, 100, 30]
      },
      {
        name: "Settings tab",
        box: [20, 122, 100, 30]
      }
    ],
    "card--elevated": [
      {
        name: "Picture",
        box: [24, 24, 260, 110]
      },
      {
        name: "Title",
        box: [36, 148, 90, 17]
      },
      {
        name: "Updated time",
        box: [36, 167, 102, 17]
      },
      {
        name: "More button",
        box: [242, 154, 30, 20]
      }
    ],
    "button--primary": [
      {
        name: "Submit form button",
        box: [24, 24, 106, 32]
      }
    ],
    "table--default": [
      {
        name: "Header",
        box: [24, 26, 380, 30]
      },
      {
        name: "Rows",
        box: [24, 57, 380, 102]
      }
    ]
  },
  reviewers: {
    "1029": [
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
        state: "approved",
        answeredAt: "2026-12-15T21:00:00.000Z",
        isOptional: false,
        reason: null
      },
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
        state: "approved",
        answeredAt: "2026-12-15T21:00:00.000Z",
        isOptional: false,
        reason: null
      }
    ],
    "1030": [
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
        state: "approved",
        answeredAt: "2026-12-16T21:00:00.000Z",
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
        state: "approved",
        answeredAt: "2026-12-16T21:00:00.000Z",
        isOptional: false,
        reason: null
      }
    ],
    "1032": [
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
        state: "approved",
        answeredAt: "2026-12-17T21:00:00.000Z",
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
        state: "approved",
        answeredAt: "2026-12-17T21:00:00.000Z",
        isOptional: false,
        reason: null
      }
    ],
    "1033": [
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
        state: "approved",
        answeredAt: "2026-12-17T21:00:00.000Z",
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
        state: "approved",
        answeredAt: "2026-12-17T21:00:00.000Z",
        isOptional: false,
        reason: null
      }
    ],
    "1034": [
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
        state: "approved",
        answeredAt: "2026-12-18T21:00:00.000Z",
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
        state: "approved",
        answeredAt: "2026-12-18T21:00:00.000Z",
        isOptional: false,
        reason: null
      }
    ],
    "1036": [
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
        state: "approved",
        answeredAt: "2026-12-18T21:00:00.000Z",
        isOptional: false,
        reason: null
      },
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
        state: "approved",
        answeredAt: "2026-12-18T21:00:00.000Z",
        isOptional: false,
        reason: null
      }
    ],
    "1038": [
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
        state: "rejected",
        answeredAt: "2026-12-21T21:00:00.000Z",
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
        state: "approved",
        answeredAt: "2026-12-21T21:00:00.000Z",
        isOptional: false,
        reason: null
      }
    ],
    "1039": [
      {
        person: {
          id: "lydia",
          name: "Lydia Bauer",
          email: "lydia@contoso.com",
          job: "Design lead",
          group: "Design systems",
          owns: ["Rating", "Link", "Info label", "Avatar group", "List", "Table"],
          canOpenProject: true
        },
        state: "approved",
        answeredAt: "2026-12-21T21:00:00.000Z",
        isOptional: false,
        reason: null
      },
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
          id: "mona",
          name: "Mona Kane",
          email: "mona@contoso.com",
          job: "Staff engineer",
          group: "Design systems",
          owns: ["Dropdown", "Switch", "Breadcrumb", "Nav", "Tabs", "Menu", "Teaching popover", "Tooltip"],
          canOpenProject: true
        },
        state: "rejected",
        answeredAt: "2026-12-21T21:00:00.000Z",
        isOptional: false,
        reason: null
      }
    ],
    "1041": [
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
        state: "approved",
        answeredAt: "2026-12-22T22:19:48.000Z",
        isOptional: false,
        reason: null
      }
    ],
    "1042": [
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
          id: "mona",
          name: "Mona Kane",
          email: "mona@contoso.com",
          job: "Staff engineer",
          group: "Design systems",
          owns: ["Dropdown", "Switch", "Breadcrumb", "Nav", "Tabs", "Menu", "Teaching popover", "Tooltip"],
          canOpenProject: true
        },
        state: "approved",
        answeredAt: "2026-12-22T22:52:48.000Z",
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
        answeredAt: "2026-12-22T22:54:48.000Z",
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
        reason: "Asked by Lydia"
      }
    ],
    "1043": [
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
      }
    ]
  },
  conversations: [
    {
      runId: "1042",
      id: "t3",
      place: {
        changeId: "dropdown--open",
        shotId: "light-d",
        x: 0.8,
        y: 0.12,
        area: null,
        part: "Dropdown field"
      },
      messages: [
        {
          id: "t3-1",
          author: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          },
          createdAt: "2026-12-22T22:48:48.000Z",
          text: "Combobox and Select still have the old corners. Can they change in the same pull request?",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "t3-2",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:51:48.060Z",
          text: "Good catch. @Mona Kane you own Dropdown, is it OK if I add them here?",
          mentions: [
            {
              id: "mona",
              name: "Mona Kane",
              memberCount: null
            }
          ],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "t3-3",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T22:52:48.120Z",
          text: "Yes, go ahead.",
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
      runId: "1042",
      id: "t1",
      place: {
        changeId: "dialog--default",
        shotId: "light-d",
        x: 0.9,
        y: 0.63,
        area: null,
        part: "Submit form button"
      },
      messages: [
        {
          id: "t1-1",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:47:48.000Z",
          text: "The blue button is on purpose. Is the longer label OK?",
          mentions: [],
          pictures: [],
          reactions: [
            {
              emoji: "👍",
              people: [
                {
                  id: "mona",
                  name: "Mona Kane",
                  email: "mona@contoso.com"
                },
                {
                  id: "daisy",
                  name: "Daisy Phillips",
                  email: "daisy@contoso.com"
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
          id: "t1-2",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T22:55:48.060Z",
          text: "It fits on a phone too. Is blue right here, @Ada Kowalski?",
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
      runId: "1042",
      id: "t2",
      place: {
        changeId: "button--primary",
        shotId: "light-d",
        x: 0.83,
        y: 0.32,
        area: null,
        part: "Submit form button"
      },
      messages: [
        {
          id: "t2-1",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T22:50:48.000Z",
          text: "Corners match the new spec now.",
          mentions: [],
          pictures: [],
          reactions: [
            {
              emoji: "🎉",
              people: [
                {
                  id: "lydia",
                  name: "Lydia Bauer",
                  email: "lydia@contoso.com"
                },
                {
                  id: "ada",
                  name: "Ada Kowalski",
                  email: "ada@contoso.com"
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
          id: "t2-2",
          author: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          },
          createdAt: "2026-12-22T22:51:48.060Z",
          text: "Do the small and large buttons change too?",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "t2-3",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:53:48.120Z",
          text: "Yes, every size gets the same corners.",
          mentions: [],
          pictures: [],
          reactions: [
            {
              emoji: "👍",
              people: [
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
      runId: "1042",
      id: "t4",
      place: null,
      messages: [
        {
          id: "t4-1",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-22T22:54:48.000Z",
          text: "The dialog test fails. Please fix that first. Everything else looks good to me.",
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
      verdict: "rejected",
      oldPicture: null
    },
    {
      runId: "1042",
      id: "t5",
      place: null,
      messages: [
        {
          id: "t5-1",
          author: {
            id: "robert",
            name: "Robert Tolbert",
            email: "robert@contoso.com"
          },
          createdAt: "2026-12-22T22:49:48.000Z",
          text: "My run “Larger control text” changes the same sizes. Whoever merges second needs a new baseline.",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "t5-2",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:50:48.060Z",
          text: "I’ll wait for yours, then run this one again.",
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
      runId: "1042",
      id: "t6",
      place: {
        changeId: "tabs--vertical",
        shotId: "light-d",
        x: 0.42,
        y: 0.6,
        area: null,
        part: "Files tab"
      },
      messages: [
        {
          id: "t6-1",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-22T22:48:48.000Z",
          text: "Is the text larger on purpose?",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "t6-2",
          author: {
            id: "lydia",
            name: "Lydia Bauer",
            email: "lydia@contoso.com"
          },
          createdAt: "2026-12-22T22:50:48.060Z",
          text: "Yes, it matches the buttons now.",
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
          id: "mona",
          name: "Mona Kane",
          email: "mona@contoso.com"
        },
        resolvedAt: "2026-12-22T22:51:48.300Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1038",
      id: "t7",
      place: {
        changeId: "popover--open",
        shotId: "light-d",
        x: 0.8,
        y: 0.45,
        area: null,
        part: null
      },
      messages: [
        {
          id: "t7-1",
          author: {
            id: "ada",
            name: "Ada Kowalski",
            email: "ada@contoso.com"
          },
          createdAt: "2026-12-21T21:00:00.000Z",
          text: "The arrow still has a sharp tip. Should it be rounder too?",
          mentions: [],
          pictures: [],
          reactions: [],
          isEdited: false,
          isDeleted: false,
          isNew: false,
          isEmailed: false
        },
        {
          id: "t7-2",
          author: {
            id: "kat",
            name: "Kat Larsson",
            email: "kat@contoso.com"
          },
          createdAt: "2026-12-21T21:09:00.000Z",
          text: "No, the spec keeps the arrow as it is.",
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
          id: "kat",
          name: "Kat Larsson",
          email: "kat@contoso.com"
        },
        resolvedAt: "2026-12-21T21:45:00.000Z"
      },
      verdict: null,
      oldPicture: null
    },
    {
      runId: "1038",
      id: "t8",
      place: {
        changeId: "menu--context",
        shotId: "light-d",
        x: 0.86,
        y: 0.5,
        area: null,
        part: null
      },
      messages: [
        {
          id: "t8-1",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-21T21:00:00.000Z",
          text: "Menus keep their old corners. Only buttons and fields get rounder.",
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
      runId: "1039",
      id: "t10",
      place: null,
      messages: [
        {
          id: "t10-1",
          author: {
            id: "mona",
            name: "Mona Kane",
            email: "mona@contoso.com"
          },
          createdAt: "2026-12-21T21:00:00.000Z",
          text: "Menus and lists need taller rows with the larger text. The rest is fine.",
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
      verdict: "rejected",
      oldPicture: null
    },
    {
      runId: "1043",
      id: "t9",
      place: {
        changeId: "card--elevated",
        shotId: "light-d",
        x: 0.46,
        y: 0.79,
        area: null,
        part: "Updated time"
      },
      messages: [
        {
          id: "t9-1",
          author: {
            id: "daisy",
            name: "Daisy Phillips",
            email: "daisy@contoso.com"
          },
          createdAt: "2026-12-22T22:54:48.000Z",
          text: "Is the second line dark enough now, @Ada Kowalski?",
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
      isUnread: false,
      isBlocking: false,
      isPartMissing: false,
      resolved: null,
      verdict: null,
      oldPicture: null
    }
  ],
  notices: [
    {
      id: "i1",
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
      id: "i2",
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
      id: "i3",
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
      id: "i4",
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
      id: "i5",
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
      id: "i6",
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
      id: "i7",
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

export default collaboration
