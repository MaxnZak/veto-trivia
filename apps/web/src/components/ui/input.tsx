import * as React from "react"
import { cn } from "cn"

/*
 * Fields of the Tapis direction: ivory on the felt, raised ivory with a fine
 * border on a card. An invalid field (aria-invalid) gets a red outline; its
 * message goes in a <FieldError> right below it.
 */
const field =
  "w-full min-w-0 rounded-xl border-2 border-input-border bg-input text-base font-medium text-input-foreground transition-[border-color] duration-150 ease-ui placeholder:font-normal placeholder:text-[#8a836f] disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-card-red"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return <input type={type} data-slot="input" className={cn(field, "h-12 px-4", className)} {...props} />
}

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea data-slot="textarea" className={cn(field, "min-h-28 px-4 py-3 leading-relaxed font-normal", className)} {...props} />
}

/** A native drop-down list, drawn like the other fields, with its chevron. */
function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <span className={cn("relative inline-flex", className)}>
      <select data-slot="select" className={cn(field, "h-12 cursor-pointer appearance-none pr-10 pl-4 text-sm")} {...props}>
        {children}
      </select>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 right-4 size-[18px] -translate-y-1/2 text-input-foreground" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </span>
  )
}

function FieldError({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="field-error" className={cn("text-sm font-semibold text-error-text", className)} {...props} />
}

function FieldHint({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="field-hint" className={cn("text-sm text-muted-foreground", className)} {...props} />
}

export { FieldError, FieldHint, Input, Select, Textarea }
