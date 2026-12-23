"use client";

import StudioGuard from "../StudioGuard";
import SchoolPhotosClient from "./SchoolPhotosClient";

// /studio/school-photos — Karl's picture-day desk. Every API behind it is
// admin-only (src/lib/schoolPhotosServer.ts).
export default function SchoolPhotosPage() {
  return (
    <StudioGuard>
      <SchoolPhotosClient />
    </StudioGuard>
  );
}
