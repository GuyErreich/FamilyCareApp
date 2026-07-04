/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { motion, useReducedMotion, type Transition, type Variants } from "framer-motion";
import { useState, type ReactNode } from "react";
import {
  listItemContentVariants,
  listItemShellVariants,
  NOTIFICATION_LAYOUT_SPRING,
} from "../../../lib/motion";

interface AnimatedListItemProps {
  children: ReactNode;
  layout?: boolean;
  /** Keep inner content visible during exit — e.g. swipe handles the visual dismiss. */
  skipContentExit?: boolean;
  shellExitTransition?: Transition;
  onExitComplete?: () => void;
}

function contentVariantsWithoutExit(reduceMotion: boolean | null): Variants {
  const base = listItemContentVariants(reduceMotion);
  return {
    ...base,
    exit: { opacity: 1, y: 0 },
  };
}

/** List row that expands/collapses its shell so the parent container resizes smoothly. */
export function AnimatedListItem({
  children,
  layout = false,
  skipContentExit = false,
  shellExitTransition,
  onExitComplete,
}: AnimatedListItemProps) {
  const reduceMotion = useReducedMotion();
  const shell = listItemShellVariants(reduceMotion, shellExitTransition);
  const content = skipContentExit
    ? contentVariantsWithoutExit(reduceMotion)
    : listItemContentVariants(reduceMotion);
  const [clipHeight, setClipHeight] = useState(false);

  return (
    <motion.div
      className="animated-list-item"
      layout={layout}
      variants={shell}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={layout ? { layout: NOTIFICATION_LAYOUT_SPRING } : undefined}
      style={clipHeight && !reduceMotion ? { overflow: "hidden" } : undefined}
      onAnimationStart={() => {
        if (!reduceMotion) setClipHeight(true);
      }}
      onAnimationComplete={(definition) => {
        if (definition === "exit") {
          onExitComplete?.();
        }
        if (!reduceMotion && definition === "animate") {
          setClipHeight(false);
        }
      }}
    >
      <motion.div
        className="animated-list-item__content"
        variants={content}
        initial="initial"
        animate="animate"
        exit="exit"
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
