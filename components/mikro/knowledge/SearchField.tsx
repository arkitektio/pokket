import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Search, X } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, TextInput, View } from 'react-native';

/** A search box that settles: `onSearch` hears the term once typing pauses. */
export function SearchField({ placeholder, onSearch }: { placeholder: string; onSearch: (term: string) => void }) {
  const colors = useThemeColors();
  const [term, setTerm] = React.useState('');
  React.useEffect(() => {
    const timeout = setTimeout(() => onSearch(term.trim()), 300);
    return () => clearTimeout(timeout);
  }, [term, onSearch]);
  return (
    <View className="mx-4 mt-2 flex-row items-center gap-2 rounded-xl border border-border bg-card px-3">
      <Search size={18} color={colors.mutedForeground} />
      <TextInput
        value={term}
        onChangeText={setTerm}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        autoCorrect={false}
        autoCapitalize="none"
        style={{ color: colors.foreground }}
        className="flex-1 py-3 text-base"
      />
      {term ? (
        <Pressable hitSlop={8} onPress={() => setTerm('')} accessibilityLabel="Clear">
          <X size={16} color={colors.mutedForeground} />
        </Pressable>
      ) : null}
    </View>
  );
}
