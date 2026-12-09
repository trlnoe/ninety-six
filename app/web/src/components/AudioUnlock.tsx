"use client";

import { useEffect } from "react";
import { unlockAudio } from "@/lib/audio";

/** Unlocks audio on the first tap/click/key so iOS/Safari allow later automatic playback. */
export function AudioUnlock() {
  useEffect(() => {
    const once = () => {
      unlockAudio();
      window.removeEventListener("pointerdown", once);
      window.removeEventListener("keydown", once);
    };
    window.addEventListener("pointerdown", once);
    window.addEventListener("keydown", once);
    return () => {
      window.removeEventListener("pointerdown", once);
      window.removeEventListener("keydown", once);
    };
  }, []);
  return null;
}
