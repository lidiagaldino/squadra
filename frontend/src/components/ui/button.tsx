import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const buttonVariants = cva(
  "group/button inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding px-6 py-3 text-sm leading-5 font-semibold whitespace-nowrap transition-colors duration-150 ease-out outline-none select-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary-container",
        outline:
          "border-border bg-surface-container-lowest text-foreground hover:bg-surface-container-low aria-expanded:bg-surface-container-low aria-expanded:text-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-lime-accent-container aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        destructive:
          "bg-error-container text-on-error-container hover:bg-error-container/80 focus-visible:border-destructive/40 focus-visible:ring-destructive/20",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "gap-2",
        xs: "min-h-8 gap-1 rounded-sm px-2 text-xs",
        sm: "min-h-9 gap-1.5 rounded-md px-3 text-[0.8rem]",
        lg: "min-h-12 gap-2 px-7",
        icon: "size-11 min-h-11 p-0",
        "icon-xs": "size-8 min-h-8 rounded-sm p-0",
        "icon-sm": "size-9 min-h-9 rounded-md p-0",
        "icon-lg": "size-12 min-h-12 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
