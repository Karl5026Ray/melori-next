"use client";

import StudioGuard from "../../StudioGuard";
import LiveBackup from "./LiveBackup";

export default function LiveBackupPage() {
  return (
    <StudioGuard>
      <LiveBackup />
    </StudioGuard>
  );
}
