import React from "react";
import { cn } from "@/lib/utils";

interface StancoLogoProps {
  compact?: boolean;
  forceLight?: boolean;
  className?: string;
}

export function StancoLogo({ compact = false, forceLight = false, className }: StancoLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      {/* Light mode transparent logo */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/stanco-logo-light.png"
        alt="STANCO"
        className={cn(
          "h-7 sm:h-8 w-auto object-contain shrink-0",
          forceLight ? "hidden" : "block dark:hidden"
        )}
      />

      {/* Dark mode transparent logo (crisp white wordmark + gold wave) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/stanco-logo-dark.png"
        alt="STANCO"
        className={cn(
          "h-7 sm:h-8 w-auto object-contain shrink-0",
          forceLight ? "block" : "hidden dark:block"
        )}
      />

      {!compact && (
        <>
          <div
            className={cn(
              "h-7 w-px shrink-0",
              forceLight ? "bg-white/25" : "bg-[#102840]/20 dark:bg-white/25"
            )}
          />
          <div className="leading-[1.1] min-w-0">
            <div
              className={cn(
                "text-[9.5px] font-bold tracking-wider uppercase",
                forceLight ? "text-white" : "text-[#102840] dark:text-white"
              )}
            >
              General
            </div>
            <div className="text-[10.5px] font-extrabold tracking-wider uppercase text-[#C99B00] dark:text-[#FFCB05]">
              Staffing
            </div>
            <div
              className={cn(
                "text-[9px] font-semibold tracking-wider uppercase",
                forceLight ? "text-slate-300" : "text-slate-600 dark:text-slate-300"
              )}
            >
              Management
            </div>
          </div>
        </>
      )}
    </div>
  );
}
