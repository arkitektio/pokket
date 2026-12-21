import { DockSpacer } from '@/components/navigation/DockSpacer';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { ActivityIndicator, Pressable } from 'react-native';

/** Under a list loaded page by page (`usePagedRows`): the next page on its way, or a way to ask again. */
export function PagedFooter({ loadingMore, moreFailed, retry }: { loadingMore: boolean; moreFailed: boolean; retry: () => void }) {
  const colors = useThemeColors();
  return (
    <>
      {loadingMore ? <ActivityIndicator className="py-4" color={colors.primary} /> : null}
      {moreFailed ? (
        <Pressable onPress={retry} accessibilityRole="button" className="items-center py-4 active:opacity-60">
          <Text className="text-sm text-muted-foreground">
            Could not load more. <Text className="text-sm font-medium text-primary">Try again</Text>
          </Text>
        </Pressable>
      ) : null}
      <DockSpacer />
    </>
  );
}
