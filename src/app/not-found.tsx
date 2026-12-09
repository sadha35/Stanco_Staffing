import React from "react";
import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-background">
      <div className="max-w-md w-full rounded-3xl bg-card border border-border shadow-float p-8 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#102840] text-[#FFCB05] flex items-center justify-center">
          <Compass className="w-7 h-7" />
        </div>
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
            404 &middot; Page Not Found
          </div>
          <h1 className="text-2xl font-extrabold text-foreground mt-1">
            We couldn&apos;t find that page
          </h1>
          <p className="text-sm text-muted-foreground mt-2">
            The route you requested does not exist or may have moved inside STANCO GSMS.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#FFCB05] hover:bg-[#E6B600] text-[#102840] text-xs font-bold transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Workspace
        </Link>
      </div>
    </div>
  );
}
