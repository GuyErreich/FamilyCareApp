/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import {
  listItemContentVariants,
  listItemShellVariants,
} from "../../../lib/motion";
import { playClickSound, playMenuCloseSound, playMenuOpenSound } from "../../../lib/sound/interactionSounds";
import { Card } from "./Card";

interface SettingsSectionProps {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

export function SettingsSection({
  title,
  summary,
  defaultOpen = false,
  children,
}: SettingsSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [clipHeight, setClipHeight] = useState(false);
  const reduceMotion = useReducedMotion();
  const panelId = useId();
  const shell = listItemShellVariants(reduceMotion);
  const content = listItemContentVariants(reduceMotion);

  const toggle = () => {
    setOpen((previous) => {
      const next = !previous;
      if (next) playMenuOpenSound();
      else playMenuCloseSound();
      return next;
    });
    playClickSound();
    navigator.vibrate?.(8);
  };

  return (
    <section className="settings-section">
      <Card>
        <button
          type="button"
          className="settings-section__trigger"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={toggle}
        >
          <span className="settings-section__heading">
            <span className="settings-section__title">{title}</span>
            {summary && !open ? (
              <span className="settings-section__summary">{summary}</span>
            ) : null}
          </span>
          <ChevronDown
            size={20}
            aria-hidden
            className={[
              "settings-section__chevron",
              open ? "settings-section__chevron--open" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          />
        </button>
        <AnimatePresence initial={false}>
          {open ? (
            <motion.div
              id={panelId}
              className="settings-section__panel"
              variants={shell}
              initial="initial"
              animate="animate"
              exit="exit"
              style={clipHeight && !reduceMotion ? { overflow: "hidden" } : undefined}
              onAnimationStart={() => {
                if (!reduceMotion) setClipHeight(true);
              }}
              onAnimationComplete={(definition) => {
                if (!reduceMotion && definition === "animate") {
                  setClipHeight(false);
                }
              }}
            >
              <motion.div
                className="settings-section__content"
                variants={content}
                initial="initial"
                animate="animate"
                exit="exit"
              >
                {children}
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </Card>
    </section>
  );
}
