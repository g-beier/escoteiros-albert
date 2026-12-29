"use client";

import * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";
import { useTextLimit } from "@geas/ui/lib/text-limit";
import { cn } from "@geas/ui/lib/utils";

function Input({ className, type, maxLength, ...props }: React.ComponentProps<"input">) {
  const limit = useTextLimit(maxLength);
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-7 w-full min-w-0 rounded-md border border-input bg-card px-2 py-0.5 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-xs/relaxed file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 md:text-xs/relaxed dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 pointer-coarse:h-9",
        className,
      )}
      {...limit}
      {...props}
    />
  );
}

export { Input };
