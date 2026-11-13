import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

/*
 * Buttons of the Tapis direction: big tactile pills set down on the table.
 * Filled buttons cast a solid shadow that flattens when pressed; outline and
 * ghost buttons cast none. Colours come from the theme tokens, so a button on
 * an ivory surface adapts on its own (the secondary one turns felt green).
 */
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full font-bold whitespace-nowrap transition-[transform,box-shadow,background-color,color,border-color,filter] duration-150 ease-ui disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px]",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[0_5px_0_var(--primary-shadow)] hover:brightness-110 active:translate-y-1 active:shadow-[0_1px_0_var(--primary-shadow)]",
        secondary:
          "bg-secondary text-secondary-foreground shadow-[0_5px_0_var(--secondary-shadow)] hover:brightness-105 active:translate-y-1 active:shadow-[0_1px_0_var(--secondary-shadow)]",
        success:
          "bg-success text-success-foreground shadow-[0_5px_0_var(--success-shadow)] hover:brightness-110 active:translate-y-1 active:shadow-[0_1px_0_var(--success-shadow)]",
        destructive:
          "bg-destructive text-destructive-foreground shadow-[0_5px_0_var(--destructive-shadow)] hover:brightness-110 active:translate-y-1 active:shadow-[0_1px_0_var(--destructive-shadow)]",
        outline: "border-2 border-border text-foreground hover:border-brass",
        ghost: "px-3 font-semibold text-foreground underline underline-offset-4 hover:text-brass [.surface_&]:hover:text-heading",
        link: "h-auto px-0 font-semibold text-foreground underline underline-offset-4 hover:text-brass [.surface_&]:hover:text-heading",
      },
      size: {
        default: "h-12 px-6 text-base",
        sm: "h-10 px-4 text-sm [&_svg:not([class*='size-'])]:size-4",
        lg: "h-14 px-8 text-lg",
        icon: "size-11",
        "icon-sm": "size-10 [&_svg:not([class*='size-'])]:size-4",
      },
    },
    compoundVariants: [
      { variant: "ghost", size: "default", class: "px-3" },
      { variant: "ghost", size: "sm", class: "px-2" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

/** On a phone, a button as wide as its column, whose label may go onto two lines instead of past the screen's edge. */
const FULL_ON_PHONE = "max-sm:h-auto max-sm:min-h-12 max-sm:w-full max-sm:shrink max-sm:py-2.5 max-sm:leading-tight max-sm:whitespace-normal"

export { Button, buttonVariants, FULL_ON_PHONE }
