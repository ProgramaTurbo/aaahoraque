"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useOrientationSession } from "./orientation-session";
import type { SavedOrientationData } from "@/lib/degrees/orientation-account-model";

export function RestoreOrientationProfile({ saved, mode }: { saved: SavedOrientationData; mode: "test" | "results" }) {
  const { setDraft, setProfile, setStep, setIsRandomProfile } = useOrientationSession();
  const router = useRouter();
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    setDraft(saved.profile);
    setProfile(saved.completed ? saved.profile : undefined);
    setStep(saved.completed && mode === "test" ? 0 : saved.step);
    setIsRandomProfile(saved.isRandomProfile);
    router.replace(saved.completed && mode === "results" ? "/degrees/personalized-results" : "/degrees/personalized-test");
  }, [saved, mode, router, setDraft, setProfile, setStep, setIsRandomProfile]);
  return <p role="status">Recuperando las respuestas guardadas en tu perfil…</p>;
}
