import { ElektroList } from '@/components/elektro/ElektroList';
import { describeMechanism } from '@/components/elektro/rows';
import { ListMechanismsDocument, type ListMechanismFragment } from '@/lib/elektro/api/graphql';

export default function MechanismsScreen() {
  return (
    <ElektroList<ListMechanismFragment>
      document={ListMechanismsDocument}
      field="mechanisms"
      describe={describeMechanism}
      what="mechanisms"
      empty={{ title: 'No mechanisms', description: 'Channel mechanisms show up here once a model pins them.' }}
    />
  );
}
