"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import { copyText } from "@/lib/songLinks";

// Small "Copy link" button. Shows "Copied" for two seconds; if the browser
// refuses the clipboard it shows the link so it can be copied by hand.
export function CopyLinkButton({
  url,
  label = "Copy link",
  className = "",
}: {
  url: string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        onClick={async (e) => {
          e.preventDefault();
          e.stopPropagation();
          const ok = await copyText(url);
          setState(ok ? "copied" : "failed");
          if (ok) setTimeout(() => setState("idle"), 2000);
        }}
        className={`inline-flex items-center gap-1 rounded-full border border-melori-border px-3 py-1.5 text-xs font-medium text-melori-text hover:border-melori-purple/40 ${className}`}
      >
        {state === "copied" ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
        {state === "copied" ? "Copied" : label}
      </button>
      {state === "failed" && (
        <span className="mt-1 select-all break-all text-[11px] text-melori-muted">{url}</span>
      )}
    </span>
  );
}
