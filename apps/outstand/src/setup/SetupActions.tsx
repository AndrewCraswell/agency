import { Button } from "@buildkitgg/shadcn/button"
import { ArrowLeft, ArrowRight, type LucideIcon } from "lucide-react"
import { useOrganization } from "../context"

type Actions = {
  navigation?: { back: () => void; skip?: string; busy?: boolean }
  label: string
  disabled?: boolean
  onContinue: () => void
  icon?: LucideIcon
}

export function SetupActions({ navigation, label, disabled, onContinue, icon: Icon = ArrowRight }: Actions) {
  const { go } = useOrganization()

  return (
    <footer className="mt-auto flex flex-wrap items-center gap-2 xl:gap-5 border-t pt-4 xl:pt-9 [&_button]:h-[42px] [&_button]:text-[13px]">
      {navigation && (
        <>
          <Button className="xl:w-[106px]" variant="outline" disabled={navigation.busy} onClick={navigation.back}>
            <ArrowLeft />
            <span className="grow">Back</span>
          </Button>
          {navigation.skip && (
            <Button variant="ghost" disabled={navigation.busy} onClick={() => navigation.skip && go(navigation.skip)}>
              Skip for now
            </Button>
          )}
        </>
      )}
      <Button className="xl:w-[218px] max-sm:w-full ml-auto" disabled={disabled} onClick={onContinue}>
        <Icon />
        <span className="grow">{label}</span>
      </Button>
    </footer>
  )
}
