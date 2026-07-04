/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ThemePaletteContext,
  THEME_PALETTES,
  type ThemePaletteContextValue,
} from "../context/themePaletteContext";
import {
  getPalette,
  getPaletteGroups,
  type PaletteId,
} from "../lib/themePalettes";
import {
  applyStoredThemePalette,
  persistThemePalette,
  readStoredPaletteId,
} from "../lib/themeStorage";

function resolveScheme(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Apply stored palette before React mounts to avoid a flash of default tokens. */
export function bootstrapThemePalette(): void {
  applyStoredThemePalette();
}

export function ThemePaletteProvider({ children }: { children: ReactNode }) {
  const [paletteId, setPaletteIdState] = useState<PaletteId>(() => readStoredPaletteId());

  const palette = useMemo(() => getPalette(paletteId), [paletteId]);

  useEffect(() => {
    persistThemePalette(palette, resolveScheme());
  }, [palette]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const current = getPalette(paletteId);
      if (current.fixedScheme) return;
      persistThemePalette(current, resolveScheme());
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [paletteId]);

  const setPaletteId = useCallback((id: PaletteId) => {
    const next = getPalette(id);
    setPaletteIdState(id);
    persistThemePalette(next, resolveScheme());
  }, []);

  const value = useMemo<ThemePaletteContextValue>(
    () => ({
      palette,
      paletteId,
      setPaletteId,
      palettes: THEME_PALETTES,
      paletteGroups: getPaletteGroups(),
    }),
    [palette, paletteId, setPaletteId],
  );

  return (
    <ThemePaletteContext.Provider value={value}>{children}</ThemePaletteContext.Provider>
  );
}

export function useThemePalette(): ThemePaletteContextValue {
  const ctx = useContext(ThemePaletteContext);
  if (!ctx) {
    throw new Error("useThemePalette must be used within ThemePaletteProvider");
  }
  return ctx;
}
