import { ElektroList } from '@/components/elektro/ElektroList';
import { describeNeuronModel } from '@/components/elektro/rows';
import { ListNeuronModelsDocument, type ListNeuronModelFragment } from '@/lib/elektro/api/graphql';

export default function NeuronModelsScreen() {
  return (
    <ElektroList<ListNeuronModelFragment>
      document={ListNeuronModelsDocument}
      field="neuronModels"
      describe={describeNeuronModel}
      what="neuron models"
      empty={{ title: 'No neuron models', description: 'Models built or imported on the desktop show up here.' }}
    />
  );
}
