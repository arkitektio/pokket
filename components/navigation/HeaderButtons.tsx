import { useThemeColors } from '@/lib/theme/BrandProvider';
import { switchPlace } from '@/lib/navigation';
import { router } from 'expo-router';
import { ChevronLeft, Search, X } from 'lucide-react-native';
import { Pressable } from 'react-native';

/** Back one step inside the place on show. */
export function BackButton() {
  const colors = useThemeColors();
  return (
    <Pressable
      onPress={() => router.back()}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Go back"
      className="mr-2 active:opacity-70"
    >
      <ChevronLeft size={26} color={colors.foreground} />
    </Pressable>
  );
}

/** Closes a full-screen viewer, back to the page it was opened from, else to `fallback` (opened by a link). */
export function CloseButton({ fallback }: { fallback: string }) {
  const colors = useThemeColors();
  return (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : switchPlace(fallback))}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Close"
      className="mr-2 active:opacity-70"
    >
      <X size={24} color={colors.foreground} />
    </Pressable>
  );
}

/** Search, in the header of a page that has no dock (a chat room). */
export function SearchButton() {
  const colors = useThemeColors();
  return (
    <Pressable
      onPress={() => router.push('/search')}
      hitSlop={10}
      accessibilityRole="search"
      accessibilityLabel="Search"
      className="ml-3 active:opacity-70"
    >
      <Search size={22} color={colors.foreground} />
    </Pressable>
  );
}
