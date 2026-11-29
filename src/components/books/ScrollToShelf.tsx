"use client";
import { useEffect } from "react";

/** Scrolls the Books page to one collection when opened from its share link. */
export default function ScrollToShelf({ id }: { id: string }) {
  useEffect(() => {
    document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [id]);
  return null;
}
