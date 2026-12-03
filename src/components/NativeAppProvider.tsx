"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { recordActiveDay } from "@/lib/appReview";

const NativeAppContext = createContext(false);

/** True only inside the iOS/Android Capacitor WebView. Always false on the web. */
export function useIsNativeApp(): boolean {
  return useContext(NativeAppContext);
}

export default function NativeAppProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [isNativeApp, setIsNativeApp] = useState(false);

  useEffect(() => {
    setIsNativeApp(document.documentElement.dataset.nativeApp === "1");
    // Counts today toward the store rating prompt's "came back on 3+ days"
    // rule. No-op outside the native app (src/lib/appReview.ts).
    recordActiveDay();
  }, []);

  return (
    <NativeAppContext.Provider value={isNativeApp}>
      {children}
    </NativeAppContext.Provider>
  );
}
