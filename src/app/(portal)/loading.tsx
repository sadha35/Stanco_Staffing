import React from "react";

export default function PortalLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-28 rounded-2xl bg-muted/80 border border-border" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-muted/70 border border-border" />
        ))}
      </div>
      <div className="h-80 rounded-2xl bg-muted/70 border border-border" />
    </div>
  );
}
