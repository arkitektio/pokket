import { LogoTree } from '@/components/blok/BlokLogo';
import { useKindSymbolTreeQuery } from '@/lib/mikro/api/graphql';
import * as React from 'react';

/**
 * A kind's own symbol (`EntityKind.symbol`, a LOGO blok drawn against no
 * demo), as orkestrator's `KindSymbol`: the tree is fetched once per kind and
 * drawn from the cache after, so a list of kinds asks for nothing twice.
 * Nothing until it is there: the caller's glyph stands in.
 */
export function KindSymbol({ kindId, fallback }: { kindId: string; fallback: React.ReactNode }) {
  const { data } = useKindSymbolTreeQuery({ variables: { id: kindId }, fetchPolicy: 'cache-first' });
  const tree = data?.entityKind?.symbol?.componentTree;
  if (tree == null) return <>{fallback}</>;
  return (
    <LogoTree
      componentTree={tree}
      // A symbol reads nothing: no demo, no task.
      demo={null}
      className="h-full w-full"
      key={data?.entityKind?.symbol?.hash}
    />
  );
}
