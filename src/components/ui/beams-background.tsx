"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface BeamsBackgroundProps {
  className?: string;
  children?: React.ReactNode;
}

export function BeamsBackground({ className, children }: BeamsBackgroundProps) {
  return (
    <div
      className={cn(
        "relative min-h-screen w-full overflow-hidden bg-background",
        className
      )}
    >
      {/* Subtle neutral ambience */}
      <div className="absolute inset-0 z-0">
        <div className="absolute left-1/2 top-0 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-muted/25 blur-[120px]" />
        <div className="absolute right-0 top-1/3 h-[400px] w-[400px] translate-x-1/3 rounded-full bg-muted/15 blur-[100px]" />
        <div className="absolute left-0 bottom-0 h-[300px] w-[300px] -translate-x-1/3 rounded-full bg-muted/20 blur-[80px]" />
      </div>

      {/* Beam lines */}
      <div className="absolute inset-0 z-0 opacity-20">
        <div className="absolute left-[10%] top-0 h-full w-[1px] bg-gradient-to-b from-transparent via-border to-transparent" />
        <div className="absolute left-[25%] top-0 h-full w-[1px] bg-gradient-to-b from-transparent via-border to-transparent" />
        <div className="absolute right-[10%] top-0 h-full w-[1px] bg-gradient-to-b from-transparent via-border to-transparent" />
        <div className="absolute right-[25%] top-0 h-full w-[1px] bg-gradient-to-b from-transparent via-border to-transparent" />
        <div className="absolute left-1/2 top-0 h-full w-[1px] bg-gradient-to-b from-transparent via-border to-transparent" />
      </div>

      {/* Content */}
      <div className="relative z-10 flex min-h-screen w-full items-center justify-center">
        {children}
      </div>
    </div>
  );
}
