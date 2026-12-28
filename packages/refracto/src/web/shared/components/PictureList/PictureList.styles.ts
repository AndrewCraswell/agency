import { listItemClassNames, makeStyles, tokens } from "@fluentui/react-components"

const { root: item, checkmark } = listItemClassNames

export const usePictureListStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    flex: "1",
    minWidth: "0",
    minHeight: "0"
  },
  search: { padding: "16px 12px 8px 16px" },
  searchBox: { width: "100%" },
  list: {
    flex: "1",
    padding: "0 6px 16px 10px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  },
  /** Until something is selected, a checkbox only shows on the item that someone points at or moves to. */
  quiet: {
    [`& .${checkmark}`]: { opacity: 0 },
    [`& .${item}:hover .${checkmark}, & .${item}:focus-visible .${checkmark}, & .${item}:has(:focus-visible) .${checkmark}`]:
      { opacity: 1 },
    "@media (hover: none)": { [`& .${checkmark}`]: { opacity: 1 } }
  },
  end: { paddingTop: "12px" },
  /** On small screens the page scrolls instead of the list, and what people can do with it stays in view. */
  footer: {
    position: "sticky",
    bottom: "0",
    zIndex: 2,
    padding: "16px",
    borderTop: `1px solid ${tokens.colorNeutralStroke3}`,
    background: tokens.colorNeutralBackground1
  },
  empty: { display: "block", padding: "10px" },
  group: { paddingTop: "12px" },
  heading: {
    display: "block",
    margin: "0",
    padding: "4px 10px 6px",
    color: tokens.colorNeutralForeground2
  }
})
