import { DockSpacer } from '@/components/navigation/DockSpacer';
import { useAlertDialog } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { type WifiProfile, useWifiProfiles, wifiProfileKey } from '@/hooks/useWifiProfiles';
import { EduroamInstance } from '@/lib/eduroam/types';
import { extractPemCertificate, useEduroam } from '@/lib/eduroam/useEduroam';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useThemeColors } from '@/lib/theme/BrandProvider';

/** The form, once the kept profiles are there to edit one of them (`?edit=` its key; without, a new one). */
export default function EduroamWifiScreen() {
    const { edit } = useLocalSearchParams<{ edit?: string }>();
    const { profiles, loading } = useWifiProfiles();
    if (edit && loading) return <View className="flex-1 bg-background" />;
    return <Form kept={edit ? profiles.find((profile) => wifiProfileKey(profile) === edit) : undefined} />;
}

function Form({ kept }: { kept?: WifiProfile }) {
  const colors = useThemeColors();
    const { saveProfile } = useWifiProfiles();
    const { initialize, search, searchResults, fetchEapConfig, loading } = useEduroam();
    const router = useRouter();
    const [university, setUniversity] = useState<EduroamInstance | null>(
        kept?.universityId
            ? {
                id: kept.universityId,
                name: kept.universityName ?? '',
                country: kept.universityCountry ?? '',
                geo: [],
                profiles: []
            }
            : null
    );
    const [identity, setIdentity] = useState(kept?.identity ?? '');
    const [anonymousIdentity, setAnonymousIdentity] = useState(kept?.anonymousIdentity ?? '');
    const [password, setPassword] = useState(kept?.password ?? '');
    const [showPassword, setShowPassword] = useState(false);
    const [eduroamSearch, setEduroamSearch] = useState('');
    const [pemCertificate, setPemCertificate] = useState(kept?.pemCertificate ?? '');
    const [skipCertValidation, setSkipCertValidation] = useState(kept?.skipCertValidation ?? false);
    const [showManualCert, setShowManualCert] = useState(false);
    const alert = useAlertDialog();

    useEffect(() => {
        initialize();
    }, [initialize]);

    useEffect(() => {
        if (university && university.profiles.length > 0 && !pemCertificate) {
            fetchEapConfig(university.profiles[0]).then((eapConfig: unknown) => {
                if (eapConfig) {
                    const pem = extractPemCertificate(eapConfig as Parameters<typeof extractPemCertificate>[0]);
                    if (pem) setPemCertificate(pem);
                }
            }).catch((err: unknown) => {
                console.warn('Failed to fetch EAP config for PEM certificate:', err);
            });
        }
    }, [university, fetchEapConfig, pemCertificate]);

    useEffect(() => {
        if (eduroamSearch.length > 2) {
            search(eduroamSearch);
        }
    }, [eduroamSearch, search]);

    const handleSave = async () => {
        if (!university || !identity || !password) {
            alert.show('Missing Fields', 'Please fill in all required fields (university, identity, and password).');
            return;
        }

        await saveProfile({
            type: 'eduroam',
            ssid: 'eduroam',
            password,
            identity,
            anonymousIdentity,
            skipCertValidation,
            universityId: university.id,
            universityName: university.name,
            universityCountry: university.country,
            pemCertificate: skipCertValidation ? undefined : pemCertificate,
        }, kept && wifiProfileKey(kept));

        router.back();
    };

    return (
        <View className="flex-1 bg-background">
            <Stack.Screen options={{ title: kept ? 'Edit Eduroam Profile' : 'Add Eduroam Profile' }} />
            <ScrollView className="flex-1" contentContainerClassName="p-5 gap-5">
                <View>
                    <Text className="text-lg font-semibold text-foreground mb-1">University / Organization</Text>
                    <Text className="text-sm text-muted-foreground mb-4">Select your institution</Text>

                    {university ? (
                        <View className="flex-row items-center justify-between p-4 bg-primary/10 rounded-xl border border-primary/20">
                            <View className="flex-1">
                                <Text className="font-semibold text-primary">{university.name}</Text>
                                <Text className="text-xs text-primary/60 mt-0.5">{university.country}</Text>
                            </View>
                            {/* Its certificate goes with it: another university has another. */}
                            <Pressable
                                onPress={() => {
                                    setUniversity(null);
                                    setPemCertificate('');
                                }}
                                className="p-2"
                            >
                                <Text className="text-primary font-semibold text-sm">Change</Text>
                            </Pressable>
                        </View>
                    ) : (
                        <View>
                            <TextInput
                                value={eduroamSearch}
                                onChangeText={setEduroamSearch}
                                placeholder="Search for your university..."
                                placeholderTextColor={colors.mutedForeground}
                                className="border border-border rounded-xl px-4 py-3 bg-card text-card-foreground mb-2"
                            />
                            {loading && (
                                <View className="py-4 items-center">
                                    <ActivityIndicator size="small" color={colors.primary} />
                                    <Text className="text-muted-foreground text-xs mt-2">Searching...</Text>
                                </View>
                            )}
                            {!loading && searchResults.length > 0 && (
                                <View className="border border-border rounded-xl bg-card max-h-48 overflow-hidden">
                                    <ScrollView nestedScrollEnabled>
                                        {searchResults.map((inst: EduroamInstance) => (
                                            <Pressable
                                                key={inst.id}
                                                onPress={() => {
                                                    setUniversity(inst);
                                                    setEduroamSearch('');
                                                }}
                                                className="p-3 border-b border-border active:bg-accent"
                                            >
                                                <Text className="font-medium text-card-foreground text-sm">{inst.name}</Text>
                                                <Text className="text-xs text-muted-foreground">{inst.country}</Text>
                                            </Pressable>
                                        ))}
                                    </ScrollView>
                                </View>
                            )}
                        </View>
                    )}
                </View>

                {university && (
                    <View>
                        <Text className="text-lg font-semibold text-foreground mb-1">Credentials</Text>
                        <Text className="text-sm text-muted-foreground mb-4">Enter your login details</Text>

                        <View className="gap-4">
                            <View>
                                <Text className="text-sm font-medium text-foreground mb-2">Identity (Username)</Text>
                                <TextInput
                                    value={identity}
                                    onChangeText={setIdentity}
                                    placeholder="user@university.edu"
                                    placeholderTextColor={colors.mutedForeground}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    className="border border-border rounded-xl px-4 py-3 bg-card text-card-foreground"
                                />
                            </View>

                            <View>
                                <Text className="text-sm font-medium text-foreground mb-2">Anonymous Identity (Optional)</Text>
                                <TextInput
                                    value={anonymousIdentity}
                                    onChangeText={setAnonymousIdentity}
                                    placeholder="anonymous@university.edu"
                                    placeholderTextColor={colors.mutedForeground}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    className="border border-border rounded-xl px-4 py-3 bg-card text-card-foreground"
                                />
                                <Text className="text-xs text-muted-foreground mt-1">
                                    Leave blank to use the default anonymous identity
                                </Text>
                            </View>

                            <View>
                                <Text className="text-sm font-medium text-foreground mb-2">Password</Text>
                                <View className="relative">
                                    <TextInput
                                        value={password}
                                        onChangeText={setPassword}
                                        placeholder="Password"
                                        placeholderTextColor={colors.mutedForeground}
                                        secureTextEntry={!showPassword}
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        className="border border-border rounded-xl px-4 py-3 bg-card text-card-foreground pr-16"
                                    />
                                    <Button
                                        variant="ghost"
                                        onPress={() => setShowPassword(!showPassword)}
                                        className="absolute right-1 top-1"
                                    >
                                        <Text className="text-xs text-muted-foreground">{showPassword ? 'Hide' : 'Show'}</Text>
                                    </Button>
                                </View>
                            </View>

                            {/* Certificate Section */}
                            <View className="p-4 bg-card rounded-xl border border-border gap-3">
                                <Text className="text-sm font-medium text-foreground">Certificate</Text>

                                <View className="flex-row items-center justify-between">
                                    <View className="flex-1 mr-3">
                                        <Text className="text-sm text-foreground">Skip certificate validation</Text>
                                        <Text className="text-xs text-muted-foreground mt-0.5">
                                            Use when your institution&apos;s CAT profile is unavailable
                                        </Text>
                                    </View>
                                    <Switch
                                        value={skipCertValidation}
                                        onValueChange={(val: boolean) => {
                                            setSkipCertValidation(val);
                                            if (val) setShowManualCert(false);
                                        }}
                                        trackColor={{ false: colors.input, true: colors.primary }}
                                        thumbColor={skipCertValidation ? colors.primary : colors.mutedForeground}
                                    />
                                </View>

                                {!skipCertValidation && (
                                    <View className="gap-2">
                                        {pemCertificate ? (
                                            <View className="flex-row items-center justify-between p-3 bg-green-500/10 rounded-lg border border-green-500/20">
                                                <Text className="text-green-400 text-xs flex-1">
                                                    Certificate loaded ({pemCertificate.length} bytes)
                                                </Text>
                                                <Pressable onPress={() => setShowManualCert((v: boolean) => !v)} className="ml-2">
                                                    <Text className="text-primary text-xs font-medium">
                                                        {showManualCert ? 'Hide' : 'Edit'}
                                                    </Text>
                                                </Pressable>
                                            </View>
                                        ) : (
                                            <View className="p-3 bg-yellow-500/10 rounded-lg border border-yellow-500/20">
                                                <Text className="text-yellow-400 text-xs">
                                                    No certificate found for this institution. Paste one manually or enable skip above.
                                                </Text>
                                            </View>
                                        )}

                                        <Pressable
                                            onPress={() => setShowManualCert((v: boolean) => !v)}
                                            className="py-2"
                                        >
                                            <Text className="text-primary text-xs font-medium">
                                                {showManualCert ? 'Hide manual entry' : 'Paste certificate manually'}
                                            </Text>
                                        </Pressable>

                                        {showManualCert && (
                                            <TextInput
                                                value={pemCertificate}
                                                onChangeText={setPemCertificate}
                                                placeholder="-----BEGIN CERTIFICATE-----&#10;...&#10;-----END CERTIFICATE-----"
                                                placeholderTextColor={colors.mutedForeground}
                                                multiline
                                                numberOfLines={6}
                                                autoCapitalize="none"
                                                autoCorrect={false}
                                                className="border border-border rounded-xl px-4 py-3 bg-background text-card-foreground font-mono text-xs"
                                                style={{ minHeight: 120, textAlignVertical: 'top' }}
                                            />
                                        )}
                                    </View>
                                )}
                            </View>

                            <Button onPress={handleSave} className="mt-2">
                                <Text className="text-primary-foreground font-medium">Save Configuration</Text>
                            </Button>
                        </View>
                    </View>
                )}
                <DockSpacer />
            </ScrollView>
        </View>
    );
}
