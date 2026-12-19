import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";

// Supabase login gateway. Uses the shared AuthForm so /social/auth and the
// top-level /login route render an identical, canonical sign-in surface
// (Google + Apple OAuth, email/password, forgot-password, sign-up link).
// The one sign-in path (src/lib/signupCopy.ts SIGN_IN_PATH). /login renders the
// same form and points its canonical here.
const description = "Sign in to your Melori account to hear every full song and join the rooms.";
export const metadata: Metadata = {
  title: { absolute: "Sign In to Melori" },
  description,
  alternates: { canonical: "/social/auth" },
  openGraph: { title: "Sign In to Melori", description, url: "/social/auth" },
  twitter: { card: "summary", title: "Sign In to Melori", description },
};

export default function AuthPage() {
  return <AuthForm />;
}
