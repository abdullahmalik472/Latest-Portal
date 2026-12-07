import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

// cva = "class variance authority": one function that returns the right classes for each variant
// and size, instead of string concatenation spread across call sites.
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-gradient-to-r from-violet-500 to-indigo-500 text-white shadow-lg shadow-violet-500/25 hover:brightness-110",
        ghost: "border border-border bg-muted/50 text-foreground/90 hover:bg-muted",
        danger: "border border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20",
        icon: "text-muted-foreground hover:bg-muted hover:text-foreground",
      },
      size: { md: "px-4 py-2.5", sm: "px-3 py-1.5", icon: "h-9 w-9" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

/**
 * asChild (Radix Slot): render the child element instead of a <button>, merging our classes and props
 * into it. <Button asChild><Link href="/x">Go</Link></Button> is a styled link, not a button-in-a-link.
 */
export function Button({ variant, size, asChild = false, loading = false, disabled, className, children, ...props }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp className={cn(buttonVariants({ variant, size }), className)} disabled={asChild ? undefined : disabled || loading} {...props}>
      {asChild ? children : (
        <>
          {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  );
}
