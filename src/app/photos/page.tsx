import type { Metadata } from "next";
import PhotoPickup from "./PhotoPickup";

// /photos — school picture-day pickup. Parents type the code from their slip;
// no account. Nothing about any child is in this page's HTML.
export const metadata: Metadata = {
  title: "Get your school photos | Karl Ray Photography",
  description: "Enter the code from your photo slip to see and download your child's school photos.",
  robots: { index: false, follow: false },
};

export default function PhotosPage() {
  return <PhotoPickup />;
}
