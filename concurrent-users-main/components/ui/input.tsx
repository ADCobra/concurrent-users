import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    className={cn("field h-14 w-full px-4 text-base", className)}
    ref={ref}
    {...props}
  />
))
Input.displayName = "Input"

export { Input }
