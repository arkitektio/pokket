import { MikroEmptyState, MikroLoadingState } from '@/components/mikro/states';
import { PagedList } from '@/components/mikro/PagedList';
import { Text } from '@/components/ui/text';
import { Guard } from '@/lib/app/App';
import { useQuery } from '@/lib/lok/funcs';
import { useLokResolve } from '@/lib/lok/media';
import { useIsAdmin } from '@/lib/lok/roles';
import { showPage } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import type { DocumentNode } from 'graphql';
import { Search, X } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** The frame every Team page stands in: signed in to lok. */
export function LokScreen({ children }: { children: React.ReactNode }) {
  return (
    <View className="flex-1 bg-background">
      <Guard.Lok connectingFallback={<MikroLoadingState message="Connecting…" />}>{children}</Guard.Lok>
    </View>
  );
}

/** An admin's page: for anyone else, a word on why there is nothing here (the server would refuse anyway). */
export function AdminScreen({ children }: { children: React.ReactNode }) {
  const admin = useIsAdmin();
  return (
    <LokScreen>
      {admin ? (
        children
      ) : (
        <MikroEmptyState title="For admins" description="Only an admin of this organization can see this page." />
      )}
    </LokScreen>
  );
}

const initials = (name: string) => {
  const words = name.trim().split(/[\s._@-]+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] ?? '?').slice(0, 2).toUpperCase();
};

/**
 * A person's (or an app's, an organization's) badge: their picture, from
 * lok's media (`useLokResolve`), else their initials, also while it loads
 * and when it does not.
 */
export function Initials({ name, url, size = 36, square }: { name: string; url?: string | null; size?: number; square?: boolean }) {
  const resolve = useLokResolve();
  const uri = resolve(url);
  const [failed, setFailed] = React.useState<string | null>(null);
  const radius = square ? size * 0.28 : size / 2;
  return (
    <View style={{ width: size, height: size, borderRadius: radius }} className="items-center justify-center overflow-hidden bg-primary/15">
      <Text style={{ fontSize: size * 0.36 }} className="font-bold text-primary">
        {initials(name)}
      </Text>
      {uri && failed !== uri ? (
        <Image
          source={{ uri }}
          onError={() => setFailed(uri)}
          accessibilityIgnoresInvertColors
          style={{ position: 'absolute', top: 0, left: 0, width: size, height: size, borderRadius: radius }}
        />
      ) : null}
    </View>
  );
}

/** One lok thing in a list, wearing its picture (a logo, an avatar) instead of a glyph. */
export function LokRow({
  href,
  title,
  detail,
  image,
  square,
  trailing,
}: {
  href: string;
  title: string;
  detail?: string | null;
  image?: string | null;
  square?: boolean;
  trailing?: React.ReactNode;
}) {
  return (
    <Pressable onPress={() => showPage(href)} accessibilityRole="link" className="flex-row items-center gap-3 border-b border-border bg-background px-4 py-2.5 active:bg-muted">
      <Initials name={title} url={image} square={square} />
      <View className="min-w-0 flex-1 gap-0.5">
        <Text numberOfLines={1} className="text-base font-medium text-foreground">
          {title}
        </Text>
        {detail ? (
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {detail}
          </Text>
        ) : null}
      </View>
      {trailing}
    </Pressable>
  );
}

/** A small rounded word: a role, a status. */
export function Pill({ label, tone = 'muted' }: { label: string; tone?: 'muted' | 'primary' | 'good' | 'bad' }) {
  const box = {
    muted: 'border-border bg-muted/40',
    primary: 'border-primary/40 bg-primary/10',
    good: 'border-emerald-500/40 bg-emerald-500/10',
    bad: 'border-destructive/40 bg-destructive/10',
  }[tone];
  return (
    <View className={`rounded-full border px-2 py-0.5 ${box}`}>
      <Text className="text-[11px] font-medium text-foreground">{label}</Text>
    </View>
  );
}

/** A search box over a list. */
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (text: string) => void; placeholder: string }) {
  const colors = useThemeColors();
  return (
    <View className="mx-4 my-2 h-10 flex-row items-center gap-2 rounded-full border border-border bg-card px-3.5">
      <Search size={15} color={colors.mutedForeground} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        autoCorrect={false}
        autoCapitalize="none"
        className="flex-1 text-[14px] text-foreground"
      />
      {value ? (
        <Pressable onPress={() => onChange('')} hitSlop={8} accessibilityLabel="Clear search">
          <X size={14} color={colors.mutedForeground} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Text that settles: what was typed, once typing rests. */
export const useSettled = (value: string, ms = 300) => {
  const [settled, setSettled] = React.useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
};

/**
 * A lok list with a search over it, thirty at a time (`PagedList`, with
 * lok's query). `variables` are the query's own; the search goes into its
 * `filters.search` unless `searchVariables` says otherwise.
 */
export function LokList<T extends { id: string }>({
  document,
  field,
  filters,
  renderItem,
  what,
  empty,
  placeholder,
  header,
}: {
  document: DocumentNode;
  field: string;
  filters?: Record<string, unknown>;
  renderItem: (item: T) => React.ReactElement;
  what: string;
  empty: { title: string; description: string };
  placeholder: string;
  header?: React.ReactNode;
}) {
  const [typed, setTyped] = React.useState('');
  const search = useSettled(typed).trim();
  const variables = { filters: { ...filters, ...(search ? { search } : {}) } };
  return (
    <>
      <SearchBox value={typed} onChange={setTyped} placeholder={placeholder} />
      {header}
      <PagedList<T>
        key={JSON.stringify(variables)}
        document={document}
        field={field}
        query={useQuery}
        variables={variables}
        renderItem={renderItem}
        what={what}
        empty={search ? { title: 'Nothing found', description: `Nothing matches “${search}”.` } : empty}
      />
    </>
  );
}

export type SheetField = { key: string; label: string; placeholder?: string; multiline?: boolean; initial?: string; required?: boolean };

/**
 * A few words asked for in a sheet: a message, a note, a new name. The
 * sheet stays up while `onSubmit` runs and says what went wrong if it fails.
 */
export function FormSheet({
  visible,
  title,
  message,
  fields,
  submitLabel,
  destructive,
  onSubmit,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  message?: string;
  fields: SheetField[];
  submitLabel: string;
  destructive?: boolean;
  onSubmit: (values: Record<string, string>) => Promise<unknown>;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const shown = { ...Object.fromEntries(fields.map((field) => [field.key, field.initial ?? ''])), ...values };
  const missing = fields.some((field) => field.required && !shown[field.key]?.trim());

  const close = () => {
    setValues({});
    setError(null);
    onClose();
  };
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(shown);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <Pressable className="flex-1 justify-end bg-black/40" onPress={close}>
          <Pressable
            onPress={() => undefined}
            style={{ paddingBottom: insets.bottom + 12 }}
            className="mx-2 mb-2 gap-3 rounded-[28px] border border-border bg-card p-4"
          >
            <View className="gap-1">
              <Text className="text-lg font-semibold text-foreground">{title}</Text>
              {message ? <Text className="text-sm text-muted-foreground">{message}</Text> : null}
            </View>
            {children}
            {fields.map((field) => (
              <View key={field.key} className="gap-1">
                <Text className="text-xs font-medium text-muted-foreground">{field.label}</Text>
                <TextInput
                  value={shown[field.key]}
                  onChangeText={(text) => setValues((was) => ({ ...was, [field.key]: text }))}
                  placeholder={field.placeholder}
                  placeholderTextColor={colors.mutedForeground}
                  multiline={field.multiline}
                  style={field.multiline ? { minHeight: 88, textAlignVertical: 'top' } : undefined}
                  className="rounded-2xl border border-border bg-background px-3.5 py-2.5 text-[15px] text-foreground"
                />
              </View>
            ))}
            {error ? <Text className="text-sm text-destructive">{error}</Text> : null}
            <View className="flex-row gap-2">
              <Pressable onPress={close} className="h-12 flex-1 items-center justify-center rounded-full border border-border active:opacity-70">
                <Text className="text-[15px] font-semibold text-foreground">Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void submit()}
                disabled={busy || missing}
                style={{ opacity: busy || missing ? 0.5 : 1 }}
                className={`h-12 flex-1 flex-row items-center justify-center gap-2 rounded-full active:opacity-80 ${destructive ? 'bg-destructive' : 'bg-primary'}`}
              >
                {busy ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : null}
                <Text className="text-[15px] font-semibold text-primary-foreground">{submitLabel}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Roles to pick, as chips; `picked` are identifiers. */
export function RoleChips({
  roles,
  picked,
  onToggle,
}: {
  roles: readonly { id: string; identifier: string; isAdminRole?: boolean | null }[];
  picked: readonly string[];
  onToggle: (identifier: string) => void;
}) {
  return (
    <View className="flex-row flex-wrap gap-1.5">
      {roles.map((role) => {
        const on = picked.includes(role.identifier);
        return (
          <Pressable
            key={role.id}
            onPress={() => onToggle(role.identifier)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            className={`h-9 justify-center rounded-full border px-3.5 ${on ? 'border-primary bg-primary' : 'border-border bg-background'}`}
          >
            <Text className={`text-[13px] font-medium ${on ? 'text-primary-foreground' : 'text-foreground'}`}>{role.identifier}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** "3 days ago", "in 2 hours": a date said the way a list says it. */
export const relative = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms)) return '';
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 365 * 864e5],
    ['month', 30 * 864e5],
    ['week', 7 * 864e5],
    ['day', 864e5],
    ['hour', 36e5],
    ['minute', 6e4],
  ];
  const format = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  for (const [unit, size] of units) if (Math.abs(ms) >= size) return format.format(Math.round(ms / size), unit);
  return 'just now';
};
