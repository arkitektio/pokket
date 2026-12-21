import { ElektroList } from '@/components/elektro/ElektroList';
import { describeElektroDataset } from '@/components/elektro/rows';
import { ListElektroArrayDatasetsDocument, type ListArrayDatasetFragment } from '@/lib/elektro/api/graphql';

export default function ElektroDatasetsScreen() {
  return (
    <ElektroList<ListArrayDatasetFragment>
      document={ListElektroArrayDatasetsDocument}
      field="arrayDatasets"
      describe={describeElektroDataset}
      what="datasets"
      empty={{ title: 'No datasets', description: 'Recordings and simulation results show up here.' }}
    />
  );
}
