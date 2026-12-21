import { ElektroScreen } from '@/components/elektro/states';
import { ELEKTRO_ICONS } from '@/components/elektro/rows';
import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { GetElektroFileDocument, type GetElektroFileQuery } from '@/lib/elektro/api/graphql';
import { elektroRoute } from '@/lib/elektro/format';
import { useQuery } from '@/lib/elektro/funcs';
import { bytesLabel, extensionOf } from '@/lib/mikro/format';

/** An uploaded raw file: what it is, and the datasets converted out of it. */
export default function ElektroFileScreen() {
  return (
    <DetailPage
      document={GetElektroFileDocument}
      query={useQuery}
      screen={ElektroScreen}
      pick={(data: GetElektroFileQuery) => data.file}
      title={(file) => file.name}
      what="file"
    >
      {(file) => (
        <>
          <Heading title={file.name} detail={bytesLabel(file.size)} />
          <FactsCard>
            <Fact label="Size" value={bytesLabel(file.size)} />
            <Fact label="Type" value={file.contentType} />
            <Fact label="Extension" value={extensionOf(file.name)} />
            <Fact label="Folder" value={file.folder?.name} />
            <Fact label="By" value={file.creator.preferredUsername || file.creator.sub} />
          </FactsCard>
          <Section
            title="Made from this file"
            items={file.derivedContainers.flatMap((link) =>
              link.container.__typename === 'ArrayDataset'
                ? [{ key: link.id, id: link.container.id, name: link.container.name, series: link.seriesIdentifier }]
                : [],
            )}
            render={(made) => (
              <MikroRow
                key={made.key}
                href={elektroRoute.arrayDataset(made.id)}
                icon={ELEKTRO_ICONS.arrayDataset}
                title={made.name}
                detail={made.series ?? undefined}
              />
            )}
          />
        </>
      )}
    </DetailPage>
  );
}
