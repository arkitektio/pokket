import { Text } from '@/components/ui/text';
import { portPlaceholder } from '@/lib/ports/presentation';
import { formatQuantity, parseQuantity, quantityUnits } from '@/lib/ports/quantity';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { cn } from '@/lib/utils';
import * as React from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { usePortField } from '../context';
import { INPUT_CLASS } from '../PortRow';
import type { FieldProps } from './Scalars';

/**
 * A magnitude and its unit, after bsx's `QuantityWidget`: the number typed
 * in, the unit picked from the port's proposed units (its reference unit
 * first). The form holds the wire string, "100 ms".
 */
export function QuantityField({ port, path, widget }: FieldProps) {
  const colors = useThemeColors();
  const { value, onChange, onBlur } = usePortField(path);
  const units = React.useMemo(() => quantityUnits(port.proposedUnits, port.referenceUnit), [port.proposedUnits, port.referenceUnit]);
  const held = parseQuantity(value, port.referenceUnit ?? units[0] ?? '');
  // A unit picked before any number is typed is kept here until there is one to send it with.
  const [pickedUnit, setPickedUnit] = React.useState<string | null>(null);
  const quantity = held.magnitude === '' && pickedUnit !== null ? { ...held, unit: pickedUnit } : held;
  const set = (next: Partial<typeof quantity>) => {
    if (next.unit !== undefined) setPickedUnit(next.unit);
    onChange(formatQuantity({ ...quantity, ...next }));
  };

  return (
    <View className="gap-2">
      <View className="flex-row items-center gap-2">
        <TextInput
          value={quantity.magnitude}
          onChangeText={(text) => set({ magnitude: text.replace(',', '.') })}
          onBlur={onBlur}
          placeholder={portPlaceholder(port, widget) || '0'}
          placeholderTextColor={colors.mutedForeground}
          keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'decimal-pad'}
          autoCorrect={false}
          style={{ color: colors.foreground }}
          className={cn(INPUT_CLASS, 'flex-1')}
        />
        {units.length <= 1 ? (
          <Text className="min-w-10 text-center text-base text-muted-foreground">{quantity.unit || units[0] || ''}</Text>
        ) : null}
      </View>
      {units.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {units.map((unit) => {
            const chosen = unit === quantity.unit;
            return (
              <Pressable
                key={unit}
                accessibilityRole="radio"
                accessibilityState={{ selected: chosen }}
                onPress={() => set({ unit })}
                className={cn('rounded-full border px-3 py-1.5', chosen ? 'border-primary bg-primary' : 'border-border bg-background')}
              >
                <Text className={cn('text-sm', chosen ? 'text-primary-foreground' : 'text-foreground')}>{unit}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}
