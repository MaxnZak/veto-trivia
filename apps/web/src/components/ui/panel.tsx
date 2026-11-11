import * as React from "react"
import { cn } from "cn"

/*
 * A panel (Tapis): a quiet area of the table, felt night on the felt, raised
 * ivory with a fine border on an ivory surface or in the light theme. For
 * groups of figures, lists and side information; never a coloured stripe.
 */
export function Panel({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="panel" className={cn("rounded-2xl bg-muted p-5 [.light_&]:border [.surface_&]:border", className)} {...props} />
}
