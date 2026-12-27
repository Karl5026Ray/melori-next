"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/social/providers/AuthProvider";
import Link from "next/link";
import { Camera, Loader2, MapPin, Plus, Users } from "lucide-react";
import EditProfileModal from "@/components/social/EditProfileModal";
import WelcomeToPage from "@/components/social/profile/WelcomeToPage";
import ProfileTabs from "@/components/social/profile/ProfileTabs";
import { ProfileRadioSwitch } from "@/components/social/profile/ProfileRadio";
import SocialMenuButton from "@/components/social/SocialMenuButton";
import SocialLinks from "@/components/social/profile/SocialLinks";
import ProfileContentModal from "@/components/social/profile/ProfileContentModal";
import type { TileContent } from "@/components/social/profile/ProfileContentTile";
import { authFetch } from "@/lib/authClient";
import { EDIT_PROFILE_PARAM, addPrompt, profileRoleLabel } from "@/lib/profileSetup";

export default function ProfilePage() {
  const { user, applyUser, refreshUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const [openItem, setOpenItem] = useState<{
    type: "video" | "photo";
    content: TileContent;
  } | null>(null);
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  // Open the edit modal when the hamburger's "Edit Profile" is tapped. That
  // control lives in the global Header now (item 2), so it reaches us via a
  // window event (same-page) or a one-shot sessionStorage flag (after a
  // cross-page navigation to /social/profile).
  useEffect(() => {
    const openEditor = () => setEditing(true);
    window.addEventListener("melori:open-edit-profile", openEditor);
    try {
      if (sessionStorage.getItem("melori:open-edit-profile") === "1") {
        sessionStorage.removeItem("melori:open-edit-profile");
        setEditing(true);
      }
    } catch {
      /* storage disabled — event path still works */
    }
    return () =>
      window.removeEventListener("melori:open-edit-profile", openEditor);
  }, []);

  // Email links land on /social/profile?edit=1: open the edit window, then
  // drop the flag so a refresh doesn't open it again.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get(EDIT_PROFILE_PARAM) !== "1") return;
    setEditing(true);
    url.searchParams.delete(EDIT_PROFILE_PARAM);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
  }, []);

  // Every signed-in user (free/superfan/artist) has a banner stored on their
  // profile row. Fetch it from the universal profile-media endpoint.
  useEffect(() => {
    let active = true;
    if (!user) return;
    (async () => {
      try {
        const res = await authFetch("/api/artist/profile-media");
        if (!res.ok) return;
        const { media } = (await res.json()) as {
          media: { banner_url: string | null } | null;
        };
        if (active) setBannerUrl(media?.banner_url ?? null);
      } catch {
        /* ignore — placeholder stays */
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  // Upload flow: POST for a signed URL → PUT the file to storage → PATCH the
  // returned public URL onto the profile. Any signed-in user may do this.
  const onBannerFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = ""; // allow re-selecting the same file
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setBannerError("Please choose an image file.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setBannerError("Banner must be under 8MB.");
      return;
    }
    setBannerError(null);
    setUploadingBanner(true);
    try {
      const signRes = await authFetch("/api/artist/profile-media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, slot: "cover" }),
      });
      if (!signRes.ok) throw new Error("Could not start upload");
      const { signedUrl, publicUrl } = (await signRes.json()) as {
        signedUrl: string;
        publicUrl: string;
      };

      const putRes = await fetch(signedUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!putRes.ok) throw new Error("Upload failed");

      const saveRes = await authFetch("/api/artist/profile-media", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicUrl, slot: "cover" }),
      });
      if (!saveRes.ok) throw new Error("Could not save banner");
      // Cache-bust so the new image shows immediately.
      setBannerUrl(`${publicUrl}?t=${Date.now()}`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setUploadingBanner(false);
    }
  };

  // Open a reel/photo in the in-app viewer (like / comment / share / save).
  const openContent = (content: TileContent, type: "video" | "photo") => {
    setOpenItem({ type, content });
  };

  if (!user) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <p className="text-melori-muted">Sign in to view your profile</p>
      </div>
    );
  }

  const view = user;
  const prompt = addPrompt({ avatarUrl: view.avatar_url, bio: view.bio });

  return (
    <div className="flex-1 overflow-y-auto animate-fade-in">
      {/* First sign-in only: "Welcome, Name. This is your page." — brief,
          translucent, fades on its own (src/lib/profileSetup.ts). */}
      <WelcomeToPage profile={view} onMakeItYours={() => setEditing(true)} />
      <div className="relative h-40 sm:h-56 md:h-64 bg-gradient-to-br from-brand-primary/25 to-brand-accent/20">
        {bannerUrl && (
          <img
            src={bannerUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-melori-void to-transparent" />

        {/* Edit-banner control — available to every signed-in user. */}
        <input
          ref={bannerInputRef}
          type="file"
          accept="image/*"
          onChange={onBannerFile}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => bannerInputRef.current?.click()}
          disabled={uploadingBanner}
          className="absolute right-3 top-3 z-10 flex items-center gap-2 rounded-full bg-black/55 px-3 py-2 text-xs font-semibold text-white backdrop-blur transition-colors hover:bg-black/70 disabled:opacity-60"
        >
          {uploadingBanner ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Uploading…
            </>
          ) : (
            <>
              <Camera className="h-4 w-4" />
              {bannerUrl ? "Change banner" : "Add banner"}
            </>
          )}
        </button>
        {bannerError && (
          <p className="absolute bottom-2 right-3 z-10 rounded-md bg-red-600/90 px-2 py-1 text-xs text-white">
            {bannerError}
          </p>
        )}
      </div>

      <div className="max-w-3xl mx-auto px-4 md:px-8 -mt-16 relative z-10 pb-28 md:pb-8">
        <div className="flex flex-col md:flex-row items-start md:items-end gap-4 mb-6">
          <div className="relative">
            <img
              src={view.avatar_url || "/favicon.png"}
              className="w-32 h-32 rounded-full border-4 border-melori-void object-cover"
              alt={view.display_name}
            />
          </div>
          <div className="flex-1 min-w-0 mb-2">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <h2 className="text-2xl font-bold">{view.display_name}</h2>
              {view.verified && (
                <span className="text-melori-purple bg-melori-purple/10 px-2 py-0.5 rounded-full text-xs font-medium">
                  Verified
                </span>
              )}
            </div>
            {profileRoleLabel(view.role) && (
              <p className="text-melori-purple font-medium text-sm mb-2 capitalize">
                {profileRoleLabel(view.role)}
              </p>
            )}
            {view.bio?.trim() && (
              <p className="text-sm leading-relaxed break-words text-melori-muted">
                {view.bio.trim()}
              </p>
            )}
            {/* Asks only for what is missing, and goes away once it's there. */}
            {prompt && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                data-testid="profile-add-prompt"
                className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-brand-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-primary/90"
              >
                <Plus className="h-4 w-4 shrink-0" />
                {prompt}
              </button>
            )}
            <SocialLinks links={view.social_links} className="mt-3" />
            {view.city && (
              <p className="mt-2 flex items-center gap-1 text-xs text-melori-muted">
                <MapPin className="h-3.5 w-3.5" />
                {view.city}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {/* Edit Profile moved into the hamburger menu (item 2). */}
            {/* Entry point to the TikTok-style profile scroller. Swipe / arrow
                through every member without leaving the social area. */}
            <Link
              href="/social/discover"
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-melori-purple/15 border border-melori-purple/40 font-medium text-sm text-white hover:bg-melori-purple/25 transition"
            >
              <Users className="h-4 w-4" />
              Discover
            </Link>
            {/* Social sits directly beside Discover and opens the four social
                apps. Messages is reachable elsewhere and is deliberately not
                listed here. */}
            <SocialMenuButton />
          </div>
        </div>

        <div className="flex gap-6 mb-8 text-sm">
          <div>
            <span className="font-bold text-melori-text">
              {view.followers_count}
            </span>{" "}
            <span className="text-melori-muted">Followers</span>
          </div>
          <div>
            <span className="font-bold text-melori-text">
              {view.following_count}
            </span>{" "}
            <span className="text-melori-muted">Following</span>
          </div>
        </div>

        {/* Radio on my page (migration 116): the same switch as on the
            public profile, since "My Profile" links land here. */}
        <ProfileRadioSwitch profileId={view.id} username={view.username} />

        {/* Tabbed profile experience: Reels · Photos · Liked · Shared · Saves ·
            Friends · Family · Birthday · Settings */}
        <ProfileTabs
          userId={view.id}
          isOwner
          onEditProfile={() => setEditing(true)}
          onOpenContent={openContent}
        />
      </div>

      {openItem && (
        <ProfileContentModal
          type={openItem.type}
          content={openItem.content}
          onClose={() => setOpenItem(null)}
        />
      )}

      {editing && (
        <EditProfileModal
          user={view}
          onClose={() => setEditing(false)}
          onSaved={(updated) => {
            // Instantly reflect the new fields everywhere (Header, sidebars,
            // this page) and then re-fetch to pick up anything the server
            // normalized (e.g. lowercased username, computed fields).
            applyUser(updated);
            void refreshUser();
          }}
        />
      )}
    </div>
  );
}
