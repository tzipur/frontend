import { createElement, forwardRef, Fragment, type ReactNode } from 'react';

// framer-motion keeps exiting elements in the DOM until their animation ends,
// which jsdom never finishes. Tests swap it for plain elements (see setup.ts).
const MOTION_PROPS = new Set([
  'initial', 'animate', 'exit', 'variants', 'transition', 'custom', 'layout',
  'whileHover', 'whileTap', 'whileFocus', 'whileInView',
  'drag', 'dragConstraints', 'dragElastic', 'onDragEnd',
]);

const cache = new Map<string, unknown>();

export const motion = new Proxy({}, {
  get: (_target, tag: string) => {
    if (!cache.has(tag)) {
      const Component = forwardRef<HTMLElement, Record<string, unknown>>((props, ref) => {
        const clean: Record<string, unknown> = { ref };
        for (const [key, value] of Object.entries(props)) {
          if (!MOTION_PROPS.has(key)) clean[key] = value;
        }
        return createElement(tag, clean);
      });
      Component.displayName = `motion.${tag}`;
      cache.set(tag, Component);
    }
    return cache.get(tag);
  },
});

export function AnimatePresence({ children }: { children?: ReactNode }) {
  return createElement(Fragment, null, children);
}
