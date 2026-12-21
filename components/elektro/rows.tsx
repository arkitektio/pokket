import type {
  ListArrayDatasetFragment,
  ListExperimentFragment,
  ListFileFragment,
  ListMechanismFragment,
  ListModelCollectionFragment,
  ListNeuronModelFragment,
} from '@/lib/elektro/api/graphql';
import { elektroRoute, simulationLabel } from '@/lib/elektro/format';
import { bytesLabel, dayLabel, shapeLabel, specLabel } from '@/lib/mikro/format';
import { Box, ChartLine, File, FlaskConical, Network, Zap } from 'lucide-react-native';

/** The glyph of each kind, as orkestrator's elektro links draw them. */
export const ELEKTRO_ICONS = {
  experiment: FlaskConical,
  neuronModel: Network,
  modelCollection: Box,
  mechanism: Zap,
  arrayDataset: ChartLine,
  file: File,
};

/**
 * What a row says about each kind. Data, not components, so a row, a tile
 * and Home's view all say the same thing (mikro's `rows.tsx`).
 */
export const describeElektroDataset = (d: ListArrayDatasetFragment) => ({
  href: elektroRoute.arrayDataset(d.id),
  icon: ELEKTRO_ICONS.arrayDataset,
  title: d.name,
  // A simulated run says how it was run; a recording, what it is.
  detail: d.simulation
    ? `${d.simulation.model.name} · ${simulationLabel(d.simulation)}`
    : [specLabel(d.spec), shapeLabel(d.shape, d.axisNames)].filter(Boolean).join(' · '),
});

export const describeExperiment = (e: ListExperimentFragment) => ({
  href: elektroRoute.experiment(e.id),
  icon: ELEKTRO_ICONS.experiment,
  title: e.name,
  detail: e.description || dayLabel(e.createdAt),
});

export const describeNeuronModel = (m: ListNeuronModelFragment) => ({
  href: elektroRoute.neuronModel(m.id),
  icon: ELEKTRO_ICONS.neuronModel,
  title: m.name,
  detail: m.description || dayLabel(m.createdAt),
});

export const describeModelCollection = (c: ListModelCollectionFragment) => ({
  href: elektroRoute.modelCollection(c.id),
  icon: ELEKTRO_ICONS.modelCollection,
  title: c.name,
  detail: c.description || dayLabel(c.createdAt),
});

export const describeMechanism = (m: ListMechanismFragment) => ({
  href: elektroRoute.mechanism(m.id),
  icon: ELEKTRO_ICONS.mechanism,
  title: m.name,
  detail:
    m.description ||
    [
      m.parameters.length ? `${m.parameters.length} parameters` : '',
      m.ions.length ? m.ions.map((ion) => ion.species).join(', ') : '',
    ]
      .filter(Boolean)
      .join(' · '),
});

export const describeElektroFile = (f: ListFileFragment) => ({
  href: elektroRoute.file(f.id),
  icon: ELEKTRO_ICONS.file,
  title: f.name,
  detail: [bytesLabel(f.size), f.contentType].filter(Boolean).join(' · '),
});
