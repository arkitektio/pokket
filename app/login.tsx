import { ArkitektLogo } from '@/components/brand/ArkitektLogo';
import { ProfileList } from '@/components/profile/ProfileList';
import { Aurora } from '@/components/ui/aurora';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Text } from '@/components/ui/text';
import { App } from '@/lib/app/App';
import { hostLabel, knownAddresses } from '@/lib/arkitekt/fakts/address';
import { discover } from '@/lib/arkitekt/fakts/discover';
import { profileTitle } from '@/lib/arkitekt/fakts/profileStorageSchema';
import { enterRise } from '@/lib/motion';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { useUpdateInfo } from '@/lib/updates/useUpdateInfo';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Check, ChevronDown, ExternalLink, Globe, HelpCircle, Lock, Plus, RefreshCw, RotateCcw, TriangleAlert, X } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const DEFAULT_ADDRESS = 'https://go.arkitekt.live';
const ABOUT = 'https://arkitekt.live/docs/introduction/basics';

/** Where a sign-in is: finding the deployment, waiting on the browser, or failed (and why). */
type Phase = { kind: 'idle' } | { kind: 'finding' } | { kind: 'approving' } | { kind: 'failed'; message: string };

/**
 * Signing in, as orkestrator's welcome screen: one thing to do on a first
 * run, the accounts on this phone when you come back. While it runs it says
 * where it is, with a way out; when it fails, where it stopped and what to
 * try. Another server is a sheet, with the ones signed in to before.
 */
export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const connect = App.useConnect();
  const profiles = App.useProfiles();
  const parkedId = App.useParkedProfileId();
  const parked = profiles.find((profile) => profile.id === parkedId);
  const { cancelAddProfile } = App.useProfileActions();
  /** Why you are here without having signed out: no network at launch, a login turned down. */
  const notice = App.useAutoLoginError();

  const [address, setAddress] = React.useState(DEFAULT_ADDRESS);
  const [phase, setPhase] = React.useState<Phase>({ kind: 'idle' });
  const [sheet, setSheet] = React.useState(false);
  const [more, setMore] = React.useState(false);
  const controller = React.useRef<AbortController | null>(null);

  React.useEffect(
    () => () => {
      controller.current?.abort();
      controller.current = null;
    },
    [],
  );

  const signIn = async (to: string = address) => {
    setAddress(to);
    setSheet(false);
    const running = new AbortController();
    controller.current = running;
    setPhase({ kind: 'finding' });
    try {
      const endpoint = await discover({ url: to, controller: running, timeout: 3000 });
      setPhase({ kind: 'approving' });
      await connect({ endpoint, controller: running });
      router.replace('/');
    } catch (error) {
      if (running.signal.aborted) {
        setPhase({ kind: 'idle' });
      } else {
        console.warn('Connect failed', error);
        setPhase({ kind: 'failed', message: error instanceof Error ? error.message : 'Unable to connect to Arkitekt' });
      }
    } finally {
      if (controller.current === running) controller.current = null;
    }
  };

  const cancel = () => {
    controller.current?.abort();
    controller.current = null;
    setPhase({ kind: 'idle' });
  };

  const back = parked
    ? () =>
        cancelAddProfile().then(
          () => router.replace('/'),
          (error: Error) => setPhase({ kind: 'failed', message: error.message }),
        )
    : null;

  const busy = phase.kind === 'finding' || phase.kind === 'approving';
  const host = hostLabel(address);

  return (
    <View className="flex-1 bg-background">
      <StatusBar style="light" />
      <Aurora style={{ bottom: undefined, height: 420 }} />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 56, paddingBottom: insets.bottom + 24 }}
        contentContainerClassName="px-6"
        keyboardShouldPersistTaps="handled"
      >
        {busy ? (
          <Steps phase={phase} host={host} onCancel={cancel} />
        ) : phase.kind === 'failed' ? (
          <Failed
            host={host}
            message={phase.message}
            hasOthers={profiles.length > 0}
            onRetry={() => void signIn()}
            onOther={() => {
              setPhase({ kind: 'idle' });
              setSheet(true);
            }}
          />
        ) : (
          <>
            {profiles.length ? <WelcomeBack /> : <FirstRun />}
            {notice ? <Text className="mt-4 text-sm text-muted-foreground">{notice}</Text> : null}
            <View className="flex-1" />
            {profiles.length ? (
              <AddAccount onPress={() => void signIn()} host={host} onChange={() => setSheet(true)} />
            ) : (
              <SignIn onPress={() => void signIn()} host={host} onChange={() => setSheet(true)} />
            )}
            {back && parked ? (
              <Pressable onPress={() => void back()} className="mt-4 items-center py-2 active:opacity-60">
                <Text className="text-sm text-primary">Back to {profileTitle(parked)}</Text>
              </Pressable>
            ) : null}
            <MoreOptions open={more} onToggle={() => setMore((was) => !was)} onOther={() => setSheet(true)} />
          </>
        )}
      </ScrollView>

      <AnotherServer
        visible={sheet}
        start={address}
        known={knownAddresses(
          profiles.map((profile) => profile.session.endpoint.base_url),
          DEFAULT_ADDRESS,
        )}
        onClose={() => setSheet(false)}
        onSignIn={(to) => void signIn(to)}
      />
    </View>
  );
}

function Title({ children }: { children: React.ReactNode }) {
  return <Text className="text-center font-semibold text-[28px] leading-9 tracking-tight text-foreground">{children}</Text>;
}

/** No accounts yet: one thing to do, and it says where it takes you. */
function FirstRun() {
  return (
    <Animated.View entering={enterRise(0)} className="items-center gap-4 pt-10">
      <ArkitektLogo size={112} />
      <View className="gap-2.5 pt-4">
        <Title>Let’s get you started</Title>
        <Text className="text-center text-[15px] leading-6 text-muted-foreground">
          Sign in to an Arkitekt deployment. Your browser opens so you can approve this phone; the accounts you add stay here.
        </Text>
      </View>
    </Animated.View>
  );
}

/** The accounts this phone already holds: tap one to go on, hold it to sign out. */
function WelcomeBack() {
  return (
    <Animated.View entering={enterRise(0)} className="gap-5">
      <View className="items-center gap-3">
        <ArkitektLogo size={76} />
        <Title>Welcome back</Title>
        <Text className="-mt-1 text-center text-sm text-muted-foreground">Choose an account, or add another.</Text>
      </View>
      <View className="rounded-3xl border border-border bg-card/80 py-2">
        <ProfileList onSwitched={() => router.replace('/')} />
      </View>
    </Animated.View>
  );
}

/** The server it signs in to, and the way to another. */
function ServerLine({ host, onChange }: { host: string; onChange: () => void }) {
  const colors = useThemeColors();
  return (
    <View className="mt-3 flex-row items-center justify-center gap-2">
      <Lock size={13} color={colors.primary} />
      <Text className="text-[13px] text-muted-foreground">{host}</Text>
      <Text className="text-[13px] text-muted-foreground">·</Text>
      <Pressable onPress={onChange} hitSlop={8} accessibilityRole="button" className="active:opacity-60">
        <Text className="text-[13px] font-semibold text-primary">Change</Text>
      </Pressable>
    </View>
  );
}

function SignIn({ onPress, host, onChange }: { onPress: () => void; host: string; onChange: () => void }) {
  const colors = useThemeColors();
  return (
    <Animated.View entering={enterRise(2)}>
      <PressableScale
        haptic
        onPress={onPress}
        accessibilityRole="button"
        className="h-14 flex-row items-center justify-center gap-2.5 rounded-2xl bg-primary"
      >
        <ExternalLink size={18} color={colors.primaryForeground} />
        <Text className="text-base font-semibold text-primary-foreground">Sign in</Text>
      </PressableScale>
      <ServerLine host={host} onChange={onChange} />
    </Animated.View>
  );
}

function AddAccount({ onPress, host, onChange }: { onPress: () => void; host: string; onChange: () => void }) {
  const colors = useThemeColors();
  return (
    <Animated.View entering={enterRise(2)} className="pt-4">
      <PressableScale
        haptic
        onPress={onPress}
        accessibilityRole="button"
        className="h-14 flex-row items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-border"
      >
        <Plus size={17} color={colors.mutedForeground} />
        <Text className="font-semibold text-muted-foreground">Add an account</Text>
      </PressableScale>
      <ServerLine host={host} onChange={onChange} />
    </Animated.View>
  );
}

function MoreOptions({ open, onToggle, onOther }: { open: boolean; onToggle: () => void; onOther: () => void }) {
  const colors = useThemeColors();
  return (
    <View className="pt-4">
      <Pressable onPress={onToggle} className="flex-row items-center justify-center gap-1.5 py-2 active:opacity-60">
        <Text className="text-sm text-muted-foreground">More options</Text>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <ChevronDown size={15} color={colors.mutedForeground} />
        </View>
      </Pressable>
      {open ? (
        <Animated.View entering={enterRise(0)} className="mt-2 overflow-hidden rounded-2xl border border-border bg-card">
          <OptionRow icon={Globe} title="Another server" detail="Your lab’s own Arkitekt" onPress={onOther} />
          <View className="h-px bg-border" />
          <OptionRow icon={HelpCircle} title="What is Arkitekt?" detail="arkitekt.live" onPress={() => void Linking.openURL(ABOUT)} />
          <View className="h-px bg-border" />
          <UpdateRow />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** What is running, and a check for a newer one: download it, then restart into it. */
function UpdateRow() {
  const colors = useThemeColors();
  const { info, check, checkNow, restart } = useUpdateInfo();
  const detail =
    check.kind === 'checking'
      ? 'Looking for a newer one…'
      : check.kind === 'current'
        ? `Up to date · ${info.version}`
        : check.kind === 'downloaded'
          ? 'A newer one is ready: restart to use it'
          : check.kind === 'unavailable'
            ? check.reason
            : check.kind === 'error'
              ? `Could not check: ${check.message}`
              : `Version ${info.version}${info.updatedAt ? `, updated ${info.updatedAt.toLocaleDateString()}` : ''}`;
  const ready = check.kind === 'downloaded';
  return (
    <View className="flex-row items-center">
      <View className="flex-1">
        <OptionRow
          icon={ready ? RotateCcw : RefreshCw}
          title={ready ? 'Restart' : 'Check for updates'}
          detail={detail}
          onPress={() => void (ready ? restart() : checkNow())}
        />
      </View>
      {check.kind === 'checking' ? <ActivityIndicator className="mr-4" size="small" color={colors.primary} /> : null}
    </View>
  );
}

function OptionRow({ icon: Icon, title, detail, onPress }: { icon: typeof Globe; title: string; detail: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable onPress={onPress} className="flex-row items-center gap-3 px-3.5 py-3 active:bg-muted">
      <View className="h-9 w-9 items-center justify-center rounded-xl border border-primary/25 bg-primary/15">
        <Icon size={16} color={colors.primary} />
      </View>
      <View className="flex-1">
        <Text className="text-sm font-semibold text-foreground">{title}</Text>
        <Text className="text-xs text-muted-foreground">{detail}</Text>
      </View>
    </Pressable>
  );
}

/** A sign-in as it runs: the steps, the one it is on, and a way out. */
function Steps({ phase, host, onCancel }: { phase: Phase; host: string; onCancel: () => void }) {
  const colors = useThemeColors();
  const found = phase.kind === 'approving';
  return (
    <View className="flex-1">
      <Animated.View entering={enterRise(0)} className="flex-row items-center gap-3.5">
        <ArkitektLogo size={56} />
        <View>
          <Text className="text-2xl font-semibold text-foreground">Signing in</Text>
          <View className="flex-row items-center gap-1.5">
            <Lock size={12} color={colors.primary} />
            <Text className="text-[13px] text-muted-foreground">{host}</Text>
          </View>
        </View>
      </Animated.View>
      <View className="pt-9">
        <Step state={found ? 'done' : 'now'} title={found ? 'Found the deployment' : 'Finding the deployment'} detail={host} />
        <Step
          state={found ? 'now' : 'next'}
          title="Approve in the browser"
          detail={found ? 'Approve this phone there, then come back here' : 'It opens once the deployment is found'}
        />
        <Step state="next" title="Reach its services" detail="Its network, when it has one, and every service" last />
      </View>
      <View className="flex-1" />
      <Pressable
        onPress={onCancel}
        accessibilityRole="button"
        className="h-12 flex-row items-center justify-center gap-2 rounded-2xl border border-border active:bg-muted"
      >
        <X size={16} color={colors.mutedForeground} />
        <Text className="font-semibold text-muted-foreground">Cancel</Text>
      </Pressable>
    </View>
  );
}

function Step({ state, title, detail, last }: { state: 'done' | 'now' | 'next'; title: string; detail: string; last?: boolean }) {
  const colors = useThemeColors();
  return (
    <View className={`flex-row gap-3.5 ${last ? '' : 'pb-6'}`} style={{ opacity: state === 'next' ? 0.5 : 1 }}>
      {last ? null : (
        <View
          style={{ position: 'absolute', left: 12, top: 30, bottom: 2, width: 2 }}
          className={state === 'done' ? 'bg-primary' : 'bg-border'}
        />
      )}
      <View className="h-[26px] w-[26px] items-center justify-center">
        {state === 'done' ? (
          <View className="h-[26px] w-[26px] items-center justify-center rounded-full bg-primary">
            <Check size={14} strokeWidth={2.6} color={colors.primaryForeground} />
          </View>
        ) : state === 'now' ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <View className="h-[26px] w-[26px] rounded-full border-[1.5px] border-border" />
        )}
      </View>
      <View className="flex-1 pt-0.5">
        <Text className="text-[15px] font-semibold text-foreground">{title}</Text>
        <Text className="text-[13px] text-muted-foreground">{detail}</Text>
      </View>
    </View>
  );
}

/** It did not work: where, and what to try. Nothing else changed. */
function Failed({
  host,
  message,
  hasOthers,
  onRetry,
  onOther,
}: {
  host: string;
  message: string;
  hasOthers: boolean;
  onRetry: () => void;
  onOther: () => void;
}) {
  const colors = useThemeColors();
  return (
    <View className="flex-1 gap-3">
      <Animated.View entering={enterRise(0)} className="h-14 w-14 items-center justify-center rounded-2xl bg-destructive/15">
        <TriangleAlert size={26} color={colors.destructive} />
      </Animated.View>
      <Animated.View entering={enterRise(1)} className="gap-2">
        <Text className="text-[26px] font-semibold leading-8 text-foreground">Couldn’t sign in to {host}</Text>
        <Text className="text-sm text-muted-foreground">
          {hasOthers ? 'Nothing was changed: your other accounts are as they were.' : 'Nothing was changed on this phone.'}
        </Text>
      </Animated.View>
      <Animated.View entering={enterRise(2)} className="rounded-2xl border border-border bg-card p-3.5">
        <Text selectable className="text-[13px] text-foreground">
          {message}
        </Text>
      </Animated.View>
      <View className="flex-1" />
      <PressableScale haptic onPress={onRetry} className="h-14 flex-row items-center justify-center gap-2 rounded-2xl bg-primary">
        <RotateCcw size={17} color={colors.primaryForeground} />
        <Text className="text-base font-semibold text-primary-foreground">Try again</Text>
      </PressableScale>
      <Pressable onPress={onOther} className="h-12 flex-row items-center justify-center gap-2 rounded-2xl bg-muted active:opacity-70">
        <Globe size={16} color={colors.foreground} />
        <Text className="font-semibold text-foreground">Another server</Text>
      </Pressable>
    </View>
  );
}

/** Another server: its address (a lab name on your network works too), or one signed in to before. */
function AnotherServer({
  visible,
  start,
  known,
  onClose,
  onSignIn,
}: {
  visible: boolean;
  start: string;
  known: string[];
  onClose: () => void;
  onSignIn: (address: string) => void;
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [value, setValue] = React.useState(start);
  const [seenStart, setSeenStart] = React.useState(start);
  if (seenStart !== start) {
    setSeenStart(start);
    setValue(start);
  }
  const typed = value.trim();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <Pressable className="flex-1 bg-black/45" onPress={onClose} accessibilityLabel="Close" />
        <View style={{ paddingBottom: insets.bottom + 16 }} className="gap-3 rounded-t-[26px] border-t border-border bg-background px-5 pt-2.5">
          <View className="h-1 w-10 self-center rounded-full bg-muted" />
          <View>
            <Text className="text-[22px] font-semibold text-foreground">Another server</Text>
            <Text className="text-[13px] text-muted-foreground">Its address, as your lab gave it to you.</Text>
          </View>
          <View className="h-[52px] flex-row items-center gap-2.5 rounded-2xl border-[1.5px] border-primary bg-card px-3.5">
            <Globe size={17} color={colors.mutedForeground} />
            <TextInput
              value={value}
              onChangeText={setValue}
              placeholder="lab.example.org"
              placeholderTextColor={colors.mutedForeground}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
              onSubmitEditing={() => typed && onSignIn(typed)}
              style={{ color: colors.foreground }}
              className="flex-1 text-[15px]"
            />
          </View>
          <Text className="px-0.5 text-xs text-muted-foreground">https:// is tried first, then http://; a lab name on your network works too.</Text>
          {known.length ? (
            <>
              <Text className="px-0.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Signed in before</Text>
              <View className="overflow-hidden rounded-2xl border border-border bg-card">
                {known.map((address, index) => (
                  <React.Fragment key={address}>
                    {index ? <View className="h-px bg-border" /> : null}
                    <Pressable onPress={() => setValue(address)} className="flex-row items-center gap-3 px-3.5 py-3 active:bg-muted">
                      <View className="h-8 w-8 items-center justify-center rounded-xl border border-primary/25 bg-primary/15">
                        <Globe size={15} color={colors.primary} />
                      </View>
                      <Text className="flex-1 text-sm font-semibold text-foreground">{hostLabel(address)}</Text>
                      {hostLabel(address) === hostLabel(value) ? <Check size={16} color={colors.primary} /> : null}
                    </Pressable>
                  </React.Fragment>
                ))}
              </View>
            </>
          ) : null}
          <PressableScale
            haptic
            disabled={!typed}
            onPress={() => onSignIn(typed)}
            accessibilityRole="button"
            className={`mt-1 h-[52px] flex-row items-center justify-center gap-2 rounded-2xl bg-primary ${typed ? '' : 'opacity-50'}`}
          >
            <ExternalLink size={17} color={colors.primaryForeground} />
            <Text numberOfLines={1} className="text-[15px] font-semibold text-primary-foreground">
              Sign in to {hostLabel(typed) || '…'}
            </Text>
          </PressableScale>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
