import { lazy, Suspense } from 'react';

const LazyAgentation = import.meta.env.DEV
  ? lazy(() =>
      import('agentation').then((mod) => ({
        default: mod.Agentation,
      }))
    )
  : null;

/**
 * Mounts the Agentation visual feedback toolbar exclusively in local Vite dev mode.
 * Returning null when import.meta.env.DEV is false ensures production builds tree-shake
 * the entire agentation dependency graph out of dist/.
 */
export function DevAgentationToolbar() {
  if (!import.meta.env.DEV || !LazyAgentation) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <LazyAgentation endpoint="http://localhost:4747" />
    </Suspense>
  );
}

export default DevAgentationToolbar;
