import {useDatalayer, type DatalayerEndpoint} from '@/lib/datalayer/useDatalayer';
import {
  GetLookupArrayDocument,
  useGetDatasetRecordingQuery,
  useGetTableRecordingQuery,
  type GetLookupArrayQuery,
  type GetLookupArrayQueryVariables,
} from '@/lib/mikro/api/graphql';
import {useMikroClient} from '@/lib/mikro/media/useMediaUrl';
import {openArray, readRegion} from '@/lib/mikro/viewer/zarr';
import type {ApolloClient} from '@apollo/client';
import * as React from 'react';
import type {AxisCoords} from './coords';
import {lookupKey, recordingAt, type HeldNumbers, type Lookup, type PositionReading, type RecordedLike} from './recordingAt';
import {tableRecorded} from './tableRecorded';

/** How a dataset was recorded, fetched once. Null while loading, and when nobody said. */
export const useDatasetRecording = (datasetId: string | null | undefined) => {
  const {data, loading, error} = useGetDatasetRecordingQuery({
    variables: {id: datasetId ?? ''},
    skip: !datasetId,
    fetchPolicy: 'cache-first',
  });
  const dataset = data?.arrayDataset;
  const recorded: RecordedLike | null = dataset?.recordedWith || dataset?.recording ? dataset : null;
  return {recorded, loading, error};
};

/** How a table was recorded, a row per event. Null while loading, and when nobody said. */
export const useTableRecording = (tableId: string): RecordedLike | null => {
  const {data} = useGetTableRecordingQuery({variables: {id: tableId}, fetchPolicy: 'cache-first'});
  const table = data?.tableDataset;
  return React.useMemo(() => (table ? tableRecorded(table) : null), [table]);
};

/** The one number an array holds at a place; null where it holds none. */
const readNumber = async (client: ApolloClient<any>, datalayer: DatalayerEndpoint, {dataset, at}: Lookup): Promise<number | null> => {
  const {data} = await client.query<GetLookupArrayQuery, GetLookupArrayQueryVariables>({query: GetLookupArrayDocument, variables: {id: dataset}});
  const {axisNames, dataArrays} = data.arrayDataset;
  const full = dataArrays.find(array => array.level === 0);
  if (!full) return null;
  const array = await openArray(full.store.key, client, datalayer);
  // Every axis as a range of one: an index along each would not come back as an array.
  const region = await readRegion(array, axisNames.map(axis => [at[axis], at[axis] + 1] as [number, number]));
  const value = Number(region.data[0]);
  return Number.isFinite(value) ? value : null;
};

/**
 * What a dataset's recording says at each of these positions, a reading per
 * read that made one, worked out here. Only a number held in an array of its
 * own is read, one element of it; its reading says so until it has landed.
 */
export const useRecordingAt = (dataset: RecordedLike, positions: readonly AxisCoords[]): PositionReading[][] => {
  const client = useMikroClient();
  const datalayer = useDatalayer();
  const [held, setHeld] = React.useState<HeldNumbers>(new Map());
  const readings = React.useMemo(() => positions.map(position => recordingAt(dataset, position, held)), [dataset, positions, held]);

  React.useEffect(() => {
    if (!datalayer) return;
    const wanted = new Map(
      readings
        .flat()
        .flatMap(reading => reading.pending)
        .map(lookup => [lookupKey(lookup), lookup]),
    );
    if (wanted.size === 0) return;
    let left = false;
    void Promise.all(
      [...wanted].map(async ([key, lookup]): Promise<[string, number | null | 'failed']> => {
        try {
          return [key, await readNumber(client, datalayer, lookup)];
        } catch (error) {
          console.warn('[recording] could not read a value out of its array', error);
          return [key, 'failed'];
        }
      }),
    ).then(read => {
      // Kept when the position has moved on: the numbers are of fixed places.
      if (!left) setHeld(previous => new Map([...previous, ...read]));
    });
    return () => {
      left = true;
    };
  }, [client, datalayer, readings]);

  return readings;
};
