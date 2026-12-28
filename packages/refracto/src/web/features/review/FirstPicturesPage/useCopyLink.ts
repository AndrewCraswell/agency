import { useNotify } from "../../../shared/hooks/useNotify.tsx"
import { useSave } from "../../../shared/hooks/useSave.ts"

/** Copies the address of the page, for someone who asks another person to look. */
export function useCopyLink() {
  const notify = useNotify()
  const save = useSave()

  return async () => {
    if (await save("The link wasn’t copied", () => navigator.clipboard.writeText(location.href))) {
      notify({ title: "Link copied" })
    }
  }
}
