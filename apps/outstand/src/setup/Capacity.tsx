import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Layers } from "lucide-react"
import { useOrganization } from "../context"
import { dollars, monthlyPrice } from "../settings/billingPreview"

export function Capacity() {
  const { data, go } = useOrganization()
  const count = data.workspaces.length + 1

  return (
    <>
      <p className="text-[15px] text-muted-foreground mt-2">
        Starter covers one workspace. Pro gives each client a separate calendar, brand kit and account list.
      </p>
      <Card className="mt-12 min-h-[153px] justify-center">
        <CardContent className="grid px-4 gap-7">
          <div className="flex items-center gap-3.5">
            <span className="rounded-lg size-[38px] grid place-items-center text-primary bg-secondary">
              <Layers size={16} />
            </span>
            <div className="grid gap-1">
              <h3>Pro for {count} workspaces</h3>
              <p className="text-muted-foreground">
                {count} workspaces at {dollars(monthlyPrice.Pro)} each
              </p>
            </div>
          </div>
          <h2 className="text-xl">{dollars(count * monthlyPrice.Pro)} a month</h2>
        </CardContent>
      </Card>
      <small className="mt-4">Estimate only. Billing is off.</small>
      <div className="mt-auto pt-5 border-t flex justify-end gap-3 [&_button]:text-[13px]">
        <Button className="w-[86px]" variant="outline" onClick={() => go("12.05")}>
          Cancel
        </Button>
        <Button className="w-40" onClick={() => go("14.02")}>
          Review upgrade
        </Button>
      </div>
    </>
  )
}
