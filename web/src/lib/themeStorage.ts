/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import {
  applyPaletteTokens,
  DEFAULT_PALETTE_ID,
  getPalette,
  resolvePaletteScheme,
  THEME_PALETTES,
  type PaletteId,
  type PaletteTokens,
  type ThemePalette,
} from "./themePalettes";

export const THEME_STORAGE_KEY = "familycare-theme";
export const THEME_TOKENS_STORAGE_KEY = "familycare-theme-tokens";
export const THEME_SCHEME_STORAGE_KEY = "familycare-theme-scheme";
const LEGACY_STORAGE_KEY = "familycare-test-palette";

function resolveScheme(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function readStoredPaletteId(): PaletteId {
  const stored =
    localStorage.getItem(THEME_STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
  if (stored && THEME_PALETTES.some((palette) => palette.id === stored)) {
    return stored as PaletteId;
  }
  return DEFAULT_PALETTE_ID;
}

function readStoredTokens(): PaletteTokens | null {
  const raw = localStorage.getItem(THEME_TOKENS_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PaletteTokens;
  } catch {
    return null;
  }
}

function readStoredScheme(): "light" | "dark" | null {
  const scheme = localStorage.getItem(THEME_SCHEME_STORAGE_KEY);
  return scheme === "dark" || scheme === "light" ? scheme : null;
}

export function persistThemePalette(palette: ThemePalette, systemScheme = resolveScheme()): void {
  applyPaletteTokens(palette, systemScheme);
  const scheme = resolvePaletteScheme(palette, systemScheme);
  const tokens = scheme === "dark" ? palette.dark : palette.light;

  try {
    localStorage.setItem(THEME_STORAGE_KEY, palette.id);
    localStorage.setItem(THEME_SCHEME_STORAGE_KEY, scheme);
    localStorage.setItem(THEME_TOKENS_STORAGE_KEY, JSON.stringify(tokens));
  } catch {
    // Storage may be blocked (private mode, quota). Theme still applies for this session.
  }
}

export function applyStoredThemePalette(): PaletteId {
  const paletteId = readStoredPaletteId();
  const palette = getPalette(paletteId);
  const cachedTokens = readStoredTokens();
  const cachedScheme = readStoredScheme();

  if (cachedTokens && cachedScheme) {
    const root = document.documentElement;
    for (const [key, value] of Object.entries(cachedTokens)) {
      root.style.setProperty(key, value);
    }
    root.dataset.palette = paletteId;
    root.style.colorScheme = cachedScheme;

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute(
        "content",
        cachedScheme === "dark" ? palette.dark["--color-surface"] : palette.themeColor,
      );
    }
    return paletteId;
  }

  applyPaletteTokens(palette, resolveScheme());
  persistThemePalette(palette, resolveScheme());
  return paletteId;
}
