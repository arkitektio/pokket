import { ElektroList } from '@/components/elektro/ElektroList';
import { describeExperiment } from '@/components/elektro/rows';
import { ListElektroExperimentsDocument, type ListExperimentFragment } from '@/lib/elektro/api/graphql';

export default function ExperimentsScreen() {
  return (
    <ElektroList<ListExperimentFragment>
      document={ListElektroExperimentsDocument}
      field="experiments"
      describe={describeExperiment}
      what="experiments"
      empty={{ title: 'No experiments', description: 'Experiments composed on the desktop show up here.' }}
    />
  );
}
