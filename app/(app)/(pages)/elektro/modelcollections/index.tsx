import { ElektroList } from '@/components/elektro/ElektroList';
import { describeModelCollection } from '@/components/elektro/rows';
import { ListModelCollectionsDocument, type ListModelCollectionFragment } from '@/lib/elektro/api/graphql';

export default function ModelCollectionsScreen() {
  return (
    <ElektroList<ListModelCollectionFragment>
      document={ListModelCollectionsDocument}
      field="modelCollections"
      describe={describeModelCollection}
      what="collections"
      empty={{ title: 'No collections', description: 'Grouped neuron models show up here.' }}
    />
  );
}
