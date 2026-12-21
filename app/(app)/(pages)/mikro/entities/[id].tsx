import { DetailPage } from '@/components/mikro/Detail';
import { Expiry } from '@/components/mikro/knowledge/Behaviours';
import { EditEntitySheet } from '@/components/mikro/knowledge/EditEntitySheet';
import { EntityStorage } from '@/components/mikro/storage/EntityStorage';
import { PutAwaySheet, STORAGE_REFETCH } from '@/components/mikro/storage/PutAwaySheet';
import { useDockAction } from '@/lib/dock';
import { PrintLabelsSheet } from '@/components/mikro/labels/PrintLabelsSheet';
import { amountText, hasBehaviour } from '@/lib/mikro/behaviours';
import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { CardList, FactRow, Heading, KnowledgeHeader, LinkPill } from '@/components/mikro/knowledge/Pieces';
import { Text } from '@/components/ui/text';
import {
  BehaviourType,
  EventCategory,
  type EntityHistoryEntryFragment,
  type EntityRelationFragment,
  GetEntityDocument,
  type GetEntityQuery,
  LineageNodeKind,
  type ListEntityEventFragment,
  useGetEntityHistoryQuery,
  useRemoveFromStorageMutation,
} from '@/lib/mikro/api/graphql';
import { dayLabel, humanize, mikroRoute } from '@/lib/mikro/format';
import { codeText, scanRoute } from '@/lib/mikro/codes';
import { valueText } from '@/lib/mikro/entityValues';
import { CATEGORY_LABEL, entityGraphRoute } from '@/lib/mikro/knowledge';
import { showDetail, showPage } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import {
  Box,
  ChevronRight,
  PackageMinus,
  PackagePlus,
  ClipboardList,
  FileText,
  History,
  type LucideIcon,
  Network,
  Pencil,
  Printer,
  ScanLine,
  Sparkles,
  Tag,
} from 'lucide-react-native';
import { usePageContext } from '@/lib/pageContext';
import * as React from 'react';
import { toast } from 'sonner-native';
import { Pressable, Switch, View } from 'react-native';

type Entity = NonNullable<GetEntityQuery['entity']>;

/** How many parts are shown as pills; the rest are a count. */
const PARTS_SHOWN = 12;

/** What it is part of, outermost first. */
const trail = (entity: Entity): { id: string; name: string }[] => {
  const out: { id: string; name: string }[] = [];
  let at: { id: string; name: string; partOf?: unknown } | null | undefined = entity.partOf;
  while (at) {
    out.unshift({ id: at.id, name: at.name });
    at = at.partOf as typeof at;
  }
  return out;
};

const EVENT_ICON: Record<EventCategory, LucideIcon> = {
  [EventCategory.Measurement]: ScanLine,
  [EventCategory.Procedure]: ClipboardList,
  [EventCategory.Occurrence]: Sparkles,
};

/** Where the data that measured it opens, for the kinds pokket has pages for. */
const DATA_ROUTE: Partial<Record<LineageNodeKind, (id: string) => string>> = {
  [LineageNodeKind.Dataset]: mikroRoute.arrayDataset,
  [LineageNodeKind.File]: mikroRoute.file,
  [LineageNodeKind.TableDataset]: mikroRoute.tableDataset,
  [LineageNodeKind.Annotation]: mikroRoute.annotation,
};

type Step = { key: string; event: ListEntityEventFragment; role: string | null; from: { id: string; name: string } | null };

/** Its history and what measured it as one story, oldest first; `inherited` steps came to what it is part of. */
const story = (entity: Entity, history: readonly EntityHistoryEntryFragment[]): Step[] => {
  const steps = new Map<string, Step>();
  for (const entry of history) {
    const from = entry.entity.id === entity.id ? null : entry.entity;
    const role = [entry.role, entry.direction ? humanize(entry.direction).toLowerCase() : null].filter(Boolean).join(' · ') || null;
    steps.set(entry.event.id, { key: entry.id, event: entry.event, role, from });
  }
  for (const event of entity.measurements) if (!steps.has(event.id)) steps.set(event.id, { key: event.id, event, role: 'measured', from: null });
  const at = (step: Step) => step.event.start ?? step.event.createdAt;
  return [...steps.values()].sort((p, q) => at(p).localeCompare(at(q)));
};

/**
 * Where a step opens: a measurement, the data it acquired (of this entity, if
 * it names it: its dataset, table or annotation); anything else, the event
 * itself, with the steps of the protocol it followed.
 */
const stepRoute = (step: Step, self: string): string => {
  const { event } = step;
  if (event.category === EventCategory.Measurement) {
    const mentions = [...event.measured].sort((p, q) => Number(q.entity.id === self) - Number(p.entity.id === self));
    for (const mention of mentions) {
      if (mention.anchor?.dataset) return mikroRoute.arrayDataset(mention.anchor.dataset.id);
      if (mention.anchor?.table) return mikroRoute.tableDataset(mention.anchor.table.id);
      if (mention.annotation) return mikroRoute.annotation(mention.annotation.id);
    }
  }
  return mikroRoute.run(event.id);
};

/** One step of its story: a dot on the line, what happened, when, and how it took part. Tap it to open what happened. */
function StepRow({ step, last, self }: { step: Step; last: boolean; self: string }) {
  const icon = EVENT_ICON[step.event.category] ?? ClipboardList;
  const title = step.event.name || step.event.protocol?.name || humanize(step.event.category);
  return (
    <Pressable
      onPress={() => showDetail(stepRoute(step, self))}
      accessibilityRole="link"
      style={step.from ? { opacity: 0.55 } : undefined}
      className="flex-row gap-3 px-4 active:bg-muted"
    >
      <View className="items-center">
        <KindTile icon={icon} size={30} round />
        {last ? null : <View className="w-0.5 flex-1 bg-border" />}
      </View>
      <View className="min-w-0 flex-1 pb-4">
        <View className="flex-row items-baseline gap-2">
          <Text numberOfLines={1} className="flex-1 text-[14px] font-semibold text-foreground">
            {title}
          </Text>
          <Text className="text-[11px] text-muted-foreground">{dayLabel(step.event.start ?? step.event.createdAt)}</Text>
        </View>
        <Text numberOfLines={2} className="text-xs text-muted-foreground">
          {[step.from ? `to ${step.from.name}` : null, step.role, step.event.protocol?.name && step.event.name ? step.event.protocol.name : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
    </Pressable>
  );
}

/** What happened to it, with a switch for what happened to what it is part of. */
function Timeline({ entity }: { entity: Entity }) {
  const colors = useThemeColors();
  const [inherited, setInherited] = React.useState(false);
  const { data } = useGetEntityHistoryQuery({ variables: { id: entity.id, inherited }, fetchPolicy: 'cache-and-network' });
  const steps = story(entity, data?.entity?.history ?? entity.history.map((entry) => ({ ...entry, direction: null, entity })));
  const ancestors = !!entity.partOf;
  if (!steps.length && !ancestors) return null;
  return (
    <>
      <Heading
        title="Timeline"
        note={
          ancestors ? (
            <View className="flex-row items-center gap-1.5">
              <Text className="text-xs text-muted-foreground">with {entity.partOf?.name}</Text>
              <Switch
                value={inherited}
                onValueChange={setInherited}
                trackColor={{ true: colors.primary, false: colors.muted }}
                style={{ transform: [{ scale: 0.8 }] }}
              />
            </View>
          ) : undefined
        }
      />
      {steps.length ? (
        steps.map((step, index) => <StepRow key={step.key} step={step} last={index === steps.length - 1} self={entity.id} />)
      ) : (
        <Text className="px-4 text-sm text-muted-foreground">Nothing has happened to it yet.</Text>
      )}
    </>
  );
}

/** A relation read from this entity's side: "expresses GFP", "next to Slice 5". */
const readRelation = (relation: EntityRelationFragment, self: string) => {
  const outgoing = relation.source.id === self;
  const partner = outgoing ? relation.target : relation.source;
  const verb = outgoing ? relation.type.label : (relation.type.inverseLabel ?? relation.type.label);
  return { partner, verb };
};

function RelationRow({ relation, self }: { relation: EntityRelationFragment; self: string }) {
  const colors = useThemeColors();
  const { partner, verb } = readRelation(relation, self);
  return (
    <Pressable onPress={() => showDetail(mikroRoute.entity(partner.id))} className="flex-row items-center gap-3 px-4 py-3 active:bg-muted">
      <KindTile kind={partner.kind} size={30} />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[14px] text-foreground">
          <Text className="text-[14px] text-muted-foreground">{verb} </Text>
          {partner.name}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          {partner.kind.label}
        </Text>
      </View>
      <ChevronRight size={16} color={colors.mutedForeground} />
    </Pressable>
  );
}

/** One thing in the world: its kind and whole, its attributes, its story, its relations and parts. */
/** What search offers on an entity: its graphs, its kind, what it is part of. */
function EntityContext({
  entity,
  onEdit,
  onPrint,
  onPutAway,
  takeOut,
}: {
  entity: Entity;
  /** Its label, once it has a code or its kind gives it one. */
  onPrint?: () => void;
  /** Its name and attributes, in a sheet: the dock's action. */
  onEdit: () => void;
  onPutAway?: () => void;
  /** Out of where it is kept, while it is kept somewhere. */
  takeOut?: { run: () => void; busy: boolean };
}) {
  // The dock holds one action: Edit. Putting it away stays in search's actions.
  useDockAction({ label: 'Edit', icon: Pencil, run: onEdit });
  usePageContext({
    kind: entity.kind.label,
    title: entity.name,
    actions: [
      { key: 'edit', label: 'Edit', description: 'Its name and attributes', icon: Pencil, run: onEdit },
      ...(onPrint ? [{ key: 'print', label: 'Print label', short: 'Print', description: 'Its code and its name', icon: Printer, run: onPrint }] : []),
      // Once only: a code names one thing for good.
      ...(entity.reference
        ? []
        : [{ key: 'code', label: 'Give it a code', short: 'Code', description: 'Scan the label on it', icon: ScanLine, run: () => showPage(scanRoute(entity.id)) }]),
      { key: 'relations', label: 'Relations', description: 'What it is part of, and related to', icon: Network, route: entityGraphRoute(entity.id, 'relations') },
      { key: 'lineage', label: 'Lineage', description: 'What happened to it, what it was made from', icon: History, route: entityGraphRoute(entity.id, 'lineage') },
      ...(entity.partOf
        ? [{ key: 'whole', label: entity.partOf.name, description: 'What it is part of', icon: Box, route: mikroRoute.entity(entity.partOf.id) }]
        : []),
      { key: 'kind', label: `All ${entity.kind.label}`, description: 'Its kind', icon: Tag, route: mikroRoute.entityKind(entity.kind.id) },
      ...(onPutAway
        ? [{ key: 'putaway', label: entity.placement ? 'Move' : 'Put away', description: 'Into a freezer, a rack, a box', icon: PackagePlus, run: onPutAway }]
        : []),
      ...(takeOut
        ? [{ key: 'takeout', label: 'Take out', description: 'Out of where it is kept', icon: PackageMinus, busy: takeOut.busy, run: takeOut.run }]
        : []),
    ],
  });
  return null;
}

/** Its stock, when its kind counts it: what is left, and how sure that is. */
function Stock({ stock }: { stock: NonNullable<Entity['stock']> }) {
  const left = stock.leftover != null ? amountText(stock.leftover, stock.unit) : null;
  return (
    <FactRow
      label="Left"
      value={
        <Text className="text-sm text-foreground">
          {left ?? 'Never said'}
          {stock.probablyEmpty ? <Text className="text-xs text-destructive"> · probably empty, check it</Text> : null}
          {stock.amount != null ? (
            <Text className="text-xs text-muted-foreground">
              {` · ${amountText(stock.amount, stock.unit)} ${stock.sinceCheck ? 'at its check' : 'to start'}, ${amountText(stock.used, stock.unit)} used`}
            </Text>
          ) : null}
        </Text>
      }
    />
  );
}

/** Where it is kept, and the sheets that put it away and edit it. */
function Storing({ entity }: { entity: Entity }) {
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [printing, setPrinting] = React.useState(false);
  const barcoded = hasBehaviour(entity.kind, BehaviourType.Barcoded);
  const storing = entity.kind.behaviours.find((b) => b.type === BehaviourType.Storable);
  const storable = storing ? (storing.storageConditions ?? null) : false;
  const offer = storable !== false || !!entity.placement;
  const [remove, { loading: removing }] = useRemoveFromStorageMutation({ refetchQueries: STORAGE_REFETCH });
  const takeOut = entity.placement
    ? {
        busy: removing,
        run: () => void remove({ variables: { input: { entity: entity.id } } }).catch((e: Error) => toast.error(e.message)),
      }
    : undefined;
  return (
    <>
      <EntityContext entity={entity} onEdit={() => setEditing(true)} onPrint={barcoded || entity.reference ? () => setPrinting(true) : undefined} onPutAway={offer ? () => setOpen(true) : undefined} takeOut={takeOut} />
      <EntityStorage entity={entity.id} storable={storable} />
      <PutAwaySheet entity={entity.id} name={entity.name} visible={open} onClose={() => setOpen(false)} />
      <PrintLabelsSheet kind={entity.kind.id} entities={[entity]} visible={printing} onClose={() => setPrinting(false)} />
      <EditEntitySheet entity={entity} visible={editing} onClose={() => setEditing(false)} />
    </>
  );
}

export default function EntityScreen() {
  const colors = useThemeColors();
  return (
    <DetailPage document={GetEntityDocument} pick={(data: GetEntityQuery) => data.entity} title={(entity) => entity.name} what="entity">
      {(entity) => {
        const ancestors = trail(entity);
        const values = (entity.attributes ?? {}) as Record<string, unknown>;
        const attributes = entity.kind.attributes
          .map((parameter) => ({ parameter, value: valueText(parameter, values[parameter.key]) }))
          .filter((row): row is { parameter: typeof row.parameter; value: string } => row.value !== null);
        const storage = entity.placement?.storage?.name;
        return (
          <View className="pb-10">
            <KnowledgeHeader
              kind={entity.kind}
              title={entity.name}
              line={
                <Text className="text-[13px] text-muted-foreground">
                  <Text onPress={() => showDetail(mikroRoute.entityKind(entity.kind.id))} className="text-[13px] font-medium text-primary">
                    {entity.kind.label}
                  </Text>
                  {` · ${CATEGORY_LABEL[entity.kind.category]}`}
                  {storage ? ` · in ${storage}` : ''}
                </Text>
              }
            >
              {ancestors.length ? (
                <View className="flex-row flex-wrap items-center gap-1">
                  {ancestors.map((ancestor) => (
                    <Pressable key={ancestor.id} onPress={() => showDetail(mikroRoute.entity(ancestor.id))} className="flex-row items-center gap-1">
                      <Text className="text-[13px] text-muted-foreground">{ancestor.name}</Text>
                      <ChevronRight size={12} color={colors.mutedForeground} />
                    </Pressable>
                  ))}
                  <Text className="text-[13px] font-semibold text-foreground">{entity.name}</Text>
                </View>
              ) : null}
            </KnowledgeHeader>

            {entity.expiresOn || entity.stock ? (
              <>
                <Heading title="Use by" />
                <CardList>
                  {[
                    entity.expiresOn ? <FactRow key="exp" label="Expires" value={<Expiry on={entity.expiresOn} />} /> : null,
                    entity.stock ? <Stock key="stock" stock={entity.stock} /> : null,
                  ].filter(Boolean)}
                </CardList>
              </>
            ) : null}

            {attributes.length ? (
              <>
                <Heading title="Attributes" />
                <CardList>
                  {attributes.map(({ parameter, value }) => (
                    <FactRow
                      key={parameter.key}
                      label={parameter.label || humanize(parameter.key)}
                      value={parameter.unit ? `${value} ${parameter.unit}` : value}
                    />
                  ))}
                </CardList>
              </>
            ) : null}

            <Storing entity={entity} />

            <Timeline entity={entity} />

            {entity.relations.length ? (
              <>
                <Heading title="Relations" note={String(entity.relations.length)} />
                <CardList>
                  {entity.relations.map((relation) => (
                    <RelationRow key={relation.id} relation={relation} self={entity.id} />
                  ))}
                </CardList>
              </>
            ) : null}

            {entity.parts.length ? (
              <>
                <Heading title="Parts" note={String(entity.parts.length)} />
                <View className="flex-row flex-wrap gap-1.5 px-4">
                  {entity.parts.slice(0, PARTS_SHOWN).map((part) => (
                    <LinkPill key={part.id} href={mikroRoute.entity(part.id)} label={part.name} kind={part.kind} />
                  ))}
                  {entity.parts.length > PARTS_SHOWN ? (
                    <Pressable
                      onPress={() => showPage(entityGraphRoute(entity.id, 'relations'))}
                      className="h-9 justify-center rounded-full border border-dashed border-border px-3 active:bg-muted"
                    >
                      <Text className="text-[13px] text-muted-foreground">+{entity.parts.length - PARTS_SHOWN}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </>
            ) : null}

            {entity.measured.length ? (
              <>
                <Heading title="Measured in" note={String(entity.measured.length)} />
                <CardList>
                  {entity.measured.map((node) => {
                    const route = DATA_ROUTE[node.kind]?.(node.id);
                    return (
                      <Pressable
                        key={node.key}
                        disabled={!route}
                        onPress={() => route && showDetail(route)}
                        className="flex-row items-center gap-3 px-4 py-3 active:bg-muted"
                      >
                        <KindTile icon={FileText} size={30} />
                        <View className="min-w-0 flex-1">
                          <Text numberOfLines={1} className="text-[14px] text-foreground">
                            {node.name}
                          </Text>
                          <Text className="text-xs text-muted-foreground">{humanize(node.kind)}</Text>
                        </View>
                        {route ? <ChevronRight size={16} color={colors.mutedForeground} /> : null}
                      </Pressable>
                    );
                  })}
                </CardList>
              </>
            ) : null}

            <Heading title="About" />
            <CardList>
              {[
                entity.reference ? <FactRow key="ref" label="Code" value={codeText(entity.reference)} /> : null,
                <FactRow
                  key="rec"
                  label="Recorded"
                  value={[dayLabel(entity.createdAt), entity.creator?.preferredUsername ? `by ${entity.creator.preferredUsername}` : null]
                    .filter(Boolean)
                    .join(' ')}
                />,
              ].filter(Boolean)}
            </CardList>
          </View>
        );
      }}
    </DetailPage>
  );
}
