import BlokRenderer from '@/components/blok/BlokRenderer';
import { LogoActiveContext } from '@/components/blok/catalog/logo';
import { BlokNodeErrorSurface, normalizeBlokComponentTree, useBlokRuntime, type BlokTaskRecord } from '@arkitektio/bsx/runtime';
import { type BlokLogoFragment, useLogoBlokQuery } from '@/lib/rekuest/api/graphql';
import { cn } from '@/lib/utils';
import * as React from 'react';
import { View } from 'react-native';

/** Where an action logo reads its task: `task`, null until the action is run. */
export const LOGO_TASK_ROOT = 'task';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * What a logo blok is drawn against (orkestrator `core/blok/logo/demo.ts`):
 * its demo (blok language v2 `demo`, which mirrors the roots: `{deps, args,
 * task, queries}`) as the data model the renderer reads. A logo never shows an
 * agent's live state, so the demo is all it reads; an agent's logo reads
 * `self`, which is `deps.self`.
 */
export const logoDataModel = (demo: unknown): Record<string, unknown> => {
  if (!isRecord(demo)) return {task: null};
  const deps = isRecord(demo.deps) ? demo.deps : {};
  return {
    deps,
    ...(deps.self !== undefined ? {self: deps.self} : {}),
    args: isRecord(demo.args) ? demo.args : {},
    queries: isRecord(demo.queries) ? demo.queries : {},
    task: demo.task ?? null,
  };
};

/** Logos never act. */
const REFUSE_EVERY_ACTION = () => true;

/** In a box this small, a node that fails is left out rather than carded. */
const NoNodeError = () => null;

/**
 * A logo blok (`<Blok kind="agent|action" context="logo">`), drawn in a box sized by
 * `className`: an agent's, an action's. After orkestrator's `BlokLogo` and
 * `ActionLogo`. No blok draws nothing, so callers keep their own fallback.
 *
 * Without a `record` it shows its demo. With one, `task` is that record, and while it runs the logo plays its animations (orkestrator's
 * `data-logo-active`; the phone has no hover to play them on).
 *
 * Orkestrator keeps each first drawing as SVG markup so a list renders no
 * bloks; React Native has no markup to keep, so the tree is fetched once per
 * blok into Apollo's cache and drawn from there.
 */
export function BlokLogo({
  blok,
  record,
  className,
}: {
  blok?: BlokLogoFragment | null;
  record?: BlokTaskRecord | null;
  className?: string;
}) {
  if (!blok) return null;
  return <LogoDrawing blokId={blok.id} record={record ?? null} className={className} />;
}

function LogoDrawing({ blokId, record, className }: { blokId: string; record: BlokTaskRecord | null; className?: string }) {
  // A logo whose blok changes while the app runs keeps its first tree until the cache is reset.
  const { data } = useLogoBlokQuery({ variables: { id: blokId }, fetchPolicy: 'cache-first' });
  const blok = data?.blok;
  return <LogoTree componentTree={blok?.componentTree} demo={blok?.demo} record={record} className={className} />;
}

/**
 * A logo's parsed tree, drawn: what `BlokLogo` draws once it has the blok,
 * and what draws a symbol that comes as a tree (a mikro kind's, which reads
 * no demo).
 */
export function LogoTree({
  componentTree,
  demo,
  record = null,
  className,
}: {
  componentTree: unknown;
  demo?: unknown;
  record?: BlokTaskRecord | null;
  className?: string;
}) {
  const roots = React.useMemo(() => normalizeBlokComponentTree((componentTree as unknown[] | null) ?? null).roots, [componentTree]);
  const initialState = React.useMemo(
    () => ({
      ...logoDataModel(demo),
      ...(record ? { [LOGO_TASK_ROOT]: record } : {}),
    }),
    // The record changes with every progress report; the sync below writes it, so the state is seeded once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [demo],
  );

  return (
    <View className={cn('shrink-0 items-center justify-center overflow-hidden', className)}>
      {componentTree != null && roots.length > 0 && (
        <LogoActiveContext.Provider value={Boolean(record?.running)}>
          <BlokNodeErrorSurface.Provider value={NoNodeError}>
            <BlokRenderer uiComponents={roots} initialState={initialState} chrome="none" refuseAction={REFUSE_EVERY_ACTION}>
              {record && <LogoTaskSync record={record} />}
            </BlokRenderer>
          </BlokNodeErrorSurface.Provider>
        </LogoActiveContext.Provider>
      )}
    </View>
  );
}

/** Keeps `task` on the latest record. */
function LogoTaskSync({ record }: { record: BlokTaskRecord }) {
  const setRuntimeValue = useBlokRuntime((state) => state.setRuntimeValue);
  React.useEffect(() => {
    setRuntimeValue(LOGO_TASK_ROOT, record);
  }, [record, setRuntimeValue]);
  return null;
}
