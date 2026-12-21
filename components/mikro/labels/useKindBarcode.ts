import { BarcodeSymbology, BehaviourType, type KindCategory, useAddKindBehavioursMutation, useGetKindBarcodeQuery } from '@/lib/mikro/api/graphql';
import * as React from 'react';
import { Alert } from 'react-native';
import { toast } from 'sonner-native';

/**
 * The sort of code a kind's things carry, null for none. `supported`: whether
 * this mikro knows of barcodes at all (an older one refuses the question).
 */
export function useKindBarcode(kind: string) {
  const { data } = useGetKindBarcodeQuery({ variables: { id: kind }, fetchPolicy: 'cache-and-network' });
  const barcode = data?.entityKind?.behaviours.find((behaviour) => behaviour.type === BehaviourType.Barcoded);
  return { symbology: barcode ? (barcode.barcodeSymbology ?? BarcodeSymbology.DataMatrix) : null, supported: !!data?.entityKind };
}

/** Say that a kind's things carry codes, asking which sort. It adds to what the kind does. */
export function useAddBarcode(kind: { id: string; key: string; label: string; category: KindCategory }) {
  const [add] = useAddKindBehavioursMutation({ refetchQueries: ['GetKindBarcode', 'GetEntityKind'] });
  return React.useCallback(() => {
    const say = (symbology: BarcodeSymbology) =>
      void add({ variables: { input: { key: kind.key, category: kind.category, behaviours: [{ barcoded: { symbology } }] } } }).then(
        () => toast.success(`Every new ${kind.label} gets a barcode`, { description: 'The ones there are get theirs when you print their labels.' }),
        (error: Error) => toast.error(`Could not add barcodes: ${error.message}`),
      );
    Alert.alert(`Give every ${kind.label} a barcode?`, 'Data Matrix is the smallest, for tubes. A QR code is read by any phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'QR code', onPress: () => say(BarcodeSymbology.Qr) },
      { text: 'Data Matrix', onPress: () => say(BarcodeSymbology.DataMatrix) },
    ]);
  }, [add, kind.key, kind.label, kind.category]);
}
