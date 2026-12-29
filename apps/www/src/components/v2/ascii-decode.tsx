"use client";

import { forwardRef, type ComponentProps } from "react";
import { AsciiReveal, AsciiSkeleton, type AsciiRevealHandle } from "ascii-reveal";
import { cn } from "@/lib/utils";

export type AsciiDecodeProps = ComponentProps<typeof AsciiReveal>;

export const AsciiDecode = forwardRef<AsciiRevealHandle, AsciiDecodeProps>(
  function AsciiDecode(
    {
      preset = "decode",
      duration = "fast",
      lazy = true,
      fallback = true,
      revealOnHydrate = true,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    return (
      <AsciiReveal
        ref={ref}
        preset={preset}
        duration={duration}
        lazy={lazy}
        fallback={fallback}
        revealOnHydrate={revealOnHydrate}
        className={cn("relative", className)}
        {...rest}
      >
        {children}
      </AsciiReveal>
    );
  },
);

export function AsciiStreamSkeleton(
  props: ComponentProps<typeof AsciiSkeleton>,
) {
  return <AsciiSkeleton variant="terminal" {...props} />;
}
