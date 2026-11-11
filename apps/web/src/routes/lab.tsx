import { createFileRoute } from "@tanstack/react-router"
import { Lab } from "@/lab/lab"

/*
 * The animation lab (SPEC TRV-12): the dice, the shuffle and the card flip of
 * the game, to replay and watch in slow motion. Reached by its address only.
 * `?frame=phone` is the same page without the app's header, shown by the lab
 * itself inside a phone-wide frame.
 */
export const Route = createFileRoute("/lab")({
  validateSearch: (search: Record<string, unknown>): { frame?: "phone" } => (search["frame"] === "phone" ? { frame: "phone" } : {}),
  component: LabPage,
})

function LabPage() {
  const { frame } = Route.useSearch()
  return <Lab framed={frame === "phone"} />
}
