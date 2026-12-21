import { DockSpacer } from '@/components/navigation/DockSpacer';
import { Appearance } from '@/components/settings/Appearance';
import { BrandColor } from '@/components/settings/BrandColor';
import { ReorderModules } from '@/components/modules/ReorderModules';
import { ModuleHome } from '@/components/navigation/ModuleHome';
import { Card, CardContent } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { App } from '@/lib/app/App';
import { TESTED, wanted } from '@/lib/arkitekt/tested';
import { profileTitle } from '@/lib/arkitekt/fakts/profileStorageSchema';
import { useAvailableModules } from '@/lib/modules/useAvailableModules';
import { useDebugMode } from '@/lib/debug/debugMode';
import { showPage } from '@/lib/navigation';
import { disablePush, enablePush, PushStatus, pushUnavailableReason, reregisterPush, usePush } from '@/lib/push/push';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { TimelineSettings } from '@/components/timeline/TimelineSettings';
import { LiveUpdates } from '@/components/rekuest/LiveUpdates';
import { ArrowUpDown, Bell, Bug, ChevronRight, Download, MapPinned, RefreshCw } from 'lucide-react-native';
import { useUpdateInfo } from '@/lib/updates/useUpdateInfo';
import * as React from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Switch, View } from 'react-native';

const describe = (status: PushStatus, org: string): { text: string; tone: 'muted' | 'ok' | 'warn' | 'error' } => {
  switch (status.kind) {
    case 'off':
      return { text: 'Off. This device receives no notifications.', tone: 'muted' };
    case 'working':
      return { text: `${status.step}…`, tone: 'muted' };
    case 'on':
      return {
        text: status.registeredAt
          ? `On. ${org} knows this device since ${new Date(status.registeredAt).toLocaleDateString()}.`
          : 'On.',
        tone: 'ok',
      };
    case 'denied':
      return { text: 'Notifications are turned off for Orkestrator in the system settings.', tone: 'warn' };
    case 'unavailable':
      return { text: status.reason, tone: 'warn' };
    case 'error':
      return { text: `Could not register: ${status.message}`, tone: 'error' };
  }
};

function PushSetting() {
  const colors = useThemeColors();
  const { record, loaded, status } = usePush();
  const active = App.useActiveProfile();
  const [busy, setBusy] = React.useState(false);
  const unavailable = pushUnavailableReason();
  const org = active ? profileTitle(active) : 'This organization';
  const { text, tone } = describe(status, org);

  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) await enablePush();
      else await disablePush();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="border-border bg-card">
      <CardContent className="gap-3 py-4">
        <View className="flex-row items-center gap-3">
          <View className="h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
            <Bell size={18} color={colors.primary} />
          </View>
          <View className="flex-1">
            <Text className="text-base font-medium text-card-foreground">Push notifications</Text>
            <Text className="text-xs text-muted-foreground">For this device, in every organization you use here.</Text>
          </View>
          {busy || status.kind === 'working' ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Switch
              value={record.enabled}
              disabled={!loaded || !!unavailable}
              onValueChange={(on) => void toggle(on)}
              trackColor={{ true: colors.primary, false: colors.muted }}
            />
          )}
        </View>
        <Text
          className={`text-sm ${
            tone === 'ok' ? 'text-emerald-500' : tone === 'warn' ? 'text-amber-500' : tone === 'error' ? 'text-destructive' : 'text-muted-foreground'
          }`}
        >
          {text}
        </Text>
        {status.kind === 'denied' ? (
          <Pressable onPress={() => void Linking.openSettings()} className="self-start rounded-lg bg-muted px-3 py-2 active:opacity-70">
            <Text className="text-sm text-foreground">Open system settings</Text>
          </Pressable>
        ) : null}
        {record.enabled && active && (status.kind === 'on' || status.kind === 'error') ? (
          // For when lok lost the channel (a reset server, a changed token it never heard of).
          <Pressable onPress={() => void reregisterPush(active.id)} className="self-start rounded-lg bg-muted px-3 py-2 active:opacity-70">
            <Text className="text-sm text-foreground">Register this device again</Text>
          </Pressable>
        ) : null}
        {record.enabled ? (
          <Text className="text-xs text-muted-foreground">
            Turning this off stops delivery to this device. {org} keeps its record of the device until it
            next tries to reach it.
          </Text>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <View className="flex-row justify-between gap-4 border-b border-border py-2">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text selectable numberOfLines={1} className="shrink text-right text-sm text-card-foreground">
        {value}
      </Text>
    </View>
  );
}

/** The release each service runs, next to the one this Pokket was tested against. */
function Services() {
  const instances = App.useFakts()?.instances ?? {};
  const reported = Object.entries(instances).filter(([key, instance]) => instance.version || TESTED[key]);
  if (!reported.length) return null;
  return (
    <Card className="border-border bg-card">
        <CardContent className="py-3">
          {reported.map(([key, instance]) => (
            <View key={key}>
              <Fact
                label={key}
                value={[instance.version ?? 'not reported', TESTED[key] ? `tested against ${TESTED[key]}` : null]
                  .filter(Boolean)
                  .join(' · ')}
              />
              {instance.satisfies === false ? (
                <Text className="pb-2 text-xs text-destructive">This Pokket wants {wanted(TESTED[key])}.</Text>
              ) : null}
            </View>
          ))}
        </CardContent>
      </Card>
  );
}

/**
 * Which Pokket this is and whether a newer one is out: first on the page, the
 * check a big button, since it is the one thing here people come back for.
 */
function UpdateCard() {
  const colors = useThemeColors();
  const { info, check, checkNow, restart } = useUpdateInfo();
  const [details, setDetails] = React.useState(false);
  const status =
    check.kind === 'checking'
      ? 'Checking…'
      : check.kind === 'current'
        ? 'You have the latest version.'
        : check.kind === 'downloaded'
          ? 'A new version is ready. Restart to use it.'
          : check.kind === 'unavailable'
            ? check.reason
            : check.kind === 'error'
              ? `Could not check: ${check.message}`
              : info.updatedAt
                ? `Updated ${info.updatedAt.toLocaleDateString()}.`
                : 'Running the version it was installed with.';

  return (
    <Card className="border-border bg-card">
      <CardContent className="gap-3 py-4">
        <View className="flex-row items-center gap-3">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
            <Download size={20} color={colors.primary} />
          </View>
          <View className="flex-1">
            <Text className="text-base font-semibold text-card-foreground">Pokket {info.version}</Text>
            <Text className={`text-xs ${check.kind === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}>{status}</Text>
          </View>
        </View>
        {check.kind === 'downloaded' ? (
          <Pressable onPress={() => void restart()} className="items-center rounded-xl bg-primary py-3 active:opacity-80">
            <Text className="text-sm font-semibold text-primary-foreground">Restart to update</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => void checkNow()}
            disabled={check.kind === 'checking'}
            accessibilityRole="button"
            className="flex-row items-center justify-center gap-2 rounded-xl bg-primary py-3 active:opacity-80"
          >
            {check.kind === 'checking' ? (
              <ActivityIndicator size="small" color={colors.primaryForeground} />
            ) : (
              <RefreshCw size={16} color={colors.primaryForeground} />
            )}
            <Text className="text-sm font-semibold text-primary-foreground">Check for updates</Text>
          </Pressable>
        )}
        <Pressable onPress={() => setDetails((open) => !open)} hitSlop={6} className="self-start active:opacity-60">
          <Text className="text-xs text-muted-foreground">{details ? 'Hide details' : 'Details'}</Text>
        </Pressable>
        {details ? (
          <View>
            <Fact label="Channel" value={info.channel} />
            <Fact label="Runtime" value={info.runtimeVersion} />
            <Fact
              label="Running"
              value={info.updateId ? `update ${info.updateId.slice(0, 8)}` : 'the version it was installed with'}
            />
            <Fact label="Updated" value={info.updatedAt ? info.updatedAt.toLocaleString() : null} />
          </View>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Row({ icon: Icon, label, onPress }: { icon: typeof Bug; label: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable onPress={onPress} className="flex-row items-center gap-3 px-4 py-3.5 active:bg-muted">
      <Icon size={18} color={colors.mutedForeground} />
      <Text className="flex-1 text-base text-foreground">{label}</Text>
      <ChevronRight size={16} color={colors.mutedForeground} />
    </Pressable>
  );
}

/** Debug mode: raw values (a task's inputs and results as JSON) where pages otherwise summarize them. */
function DebugModeRow() {
  const colors = useThemeColors();
  const debug = useDebugMode((state) => state.debug);
  const setDebug = useDebugMode((state) => state.setDebug);
  return (
    <View className="flex-row items-center gap-3 border-b border-border px-4 py-3">
      <Bug size={18} color={colors.mutedForeground} />
      <View className="flex-1">
        <Text className="text-base text-foreground">Debug mode</Text>
        <Text className="text-xs text-muted-foreground">Show raw values, such as a task’s inputs and results as JSON.</Text>
      </View>
      <Switch value={debug} onValueChange={setDebug} trackColor={{ true: colors.primary, false: colors.muted }} />
    </View>
  );
}

/** The backup lives with its service now; from here, a way there when this organization has it. */
function LokateLink() {
  const lokate = useAvailableModules().some((m) => m.key === 'lokate');
  if (!lokate) return null;
  return (
    <Card className="overflow-hidden border-border bg-card">
      <Row icon={MapPinned} label="Backup to your organization: Lokate" onPress={() => showPage('/lokate')} />
    </Card>
  );
}

/** Home's modules, which are on and in what order: in the pager, its chips and search's places. */
function SortModulesRow() {
  // Those turned off too, to turn them back on.
  const available = useAvailableModules({ includeOff: true });
  const modules = React.useMemo(() => available.filter((m) => m.key !== 'home'), [available]);
  const [sorting, setSorting] = React.useState(false);
  return (
    <>
      <Card className="overflow-hidden border-border bg-card">
        <Row icon={ArrowUpDown} label="Show and sort modules" onPress={() => setSorting(true)} />
      </Card>
      <ReorderModules visible={sorting} modules={modules} onClose={() => setSorting(false)} />
    </>
  );
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <View className="gap-2">
    <Text className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</Text>
    {children}
  </View>
);

/**
 * Settings: everything of this phone and of the app, not of an organization.
 * Its pages first (timeline, notifications, Wi-Fi, device setup), then which
 * Pokket this is with the update check, then the settings by what they are
 * about: how it looks, what reaches you, where you were, how it connects.
 */
export default function SettingsScreen() {
  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="pb-10">
      <ModuleHome moduleKey="settings" />
      <View className="gap-6 px-4 py-6">
        <UpdateCard />
        <Section title="Appearance">
          <Appearance />
          <BrandColor />
          <SortModulesRow />
        </Section>
        <Section title="Notifications">
          <PushSetting />
        </Section>
        <Section title="Location timeline">
          <TimelineSettings />
          <LokateLink />
        </Section>
        <Section title="Connection">
          <LiveUpdates />
          <Services />
        </Section>
        <Section title="Advanced">
          <Card className="overflow-hidden border-border bg-card">
            <DebugModeRow />
            <Row icon={Bug} label="Debug" onPress={() => showPage('/debug')} />
          </Card>
        </Section>
      </View>
      <DockSpacer />
    </ScrollView>
  );
}
