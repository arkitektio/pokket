import { ElektroScreen } from '@/components/elektro/states';
import { describeNeuronModel } from '@/components/elektro/rows';
import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { GetModelCollectionDocument, type GetModelCollectionQuery } from '@/lib/elektro/api/graphql';
import { countLabel } from '@/lib/elektro/format';
import { useQuery } from '@/lib/elektro/funcs';
import { dayLabel } from '@/lib/mikro/format';

/** A collection of neuron models: what it holds. How each differs is on the model's page. */
export default function ModelCollectionScreen() {
  return (
    <DetailPage
      document={GetModelCollectionDocument}
      query={useQuery}
      screen={ElektroScreen}
      pick={(data: GetModelCollectionQuery) => data.modelCollection}
      title={(collection) => collection.name}
      what="collection"
    >
      {(collection) => (
        <>
          <Heading title={collection.name} detail={collection.description} />
          <FactsCard>
            <Fact label="Models" value={countLabel(collection.models.length, 'model')} />
            <Fact label="Created" value={dayLabel(collection.createdAt)} />
            <Fact label="By" value={collection.creator?.preferredUsername ?? collection.creator?.sub} />
          </FactsCard>
          <Section
            title="Models"
            items={collection.models}
            render={(model) => <MikroRow key={model.id} {...describeNeuronModel(model)} />}
          />
        </>
      )}
    </DetailPage>
  );
}
