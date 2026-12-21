import { DockSpacer } from '@/components/navigation/DockSpacer';
import { useAlertDialog } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { type WifiProfile, useWifiProfiles, wifiProfileKey } from '@/hooks/useWifiProfiles';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { useThemeColors } from '@/lib/theme/BrandProvider';

/** The form, once the kept profiles are there to edit one of them (`?edit=` its key; without, a new one). */
export default function StandardWifiScreen() {
    const { edit } = useLocalSearchParams<{ edit?: string }>();
    const { profiles, loading } = useWifiProfiles();
    if (edit && loading) return <View className="flex-1 bg-background" />;
    return <Form kept={edit ? profiles.find((profile) => wifiProfileKey(profile) === edit) : undefined} />;
}

function Form({ kept }: { kept?: WifiProfile }) {
  const colors = useThemeColors();
    const [showPassword, setShowPassword] = useState(false);
    const { saveProfile } = useWifiProfiles();
    const router = useRouter();
    const [ssid, setSsid] = useState(kept?.ssid ?? '');
    const [password, setPassword] = useState(kept?.password ?? '');
    const alert = useAlertDialog();

    const handleSave = async () => {
        if (!ssid) {
            alert.show('Missing Field', 'SSID is required. Please enter the network name.');
            return;
        }

        await saveProfile({
            type: 'standard',
            ssid,
            password,
        }, kept && wifiProfileKey(kept));

        router.back();
    };

    return (
        <View className="flex-1 bg-background">
            <Stack.Screen options={{ title: kept ? 'Edit Standard Wi-Fi' : 'Add Standard Wi-Fi' }} />
            <ScrollView className="flex-1" contentContainerClassName="p-5 gap-5">
                <View>
                    <Text className="text-lg font-semibold text-foreground mb-1">Wi-Fi Details</Text>
                    <Text className="text-sm text-muted-foreground">Enter your network credentials</Text>
                </View>

                <View className="gap-4">
                    <View>
                        <Text className="text-sm font-medium text-foreground mb-2">Network Name (SSID)</Text>
                        <TextInput
                            value={ssid}
                            onChangeText={setSsid}
                            placeholder="Enter Wi-Fi SSID"
                            placeholderTextColor={colors.mutedForeground}
                            autoCapitalize="none"
                            autoCorrect={false}
                            className="border border-border rounded-xl px-4 py-3 bg-card text-card-foreground"
                        />
                    </View>

                    <View>
                        <Text className="text-sm font-medium text-foreground mb-2">Password</Text>
                        <View className="relative">
                            <TextInput
                                value={password}
                                onChangeText={setPassword}
                                placeholder="Enter Wi-Fi password"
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

                    <Button onPress={handleSave} className="mt-2">
                        <Text className="text-primary-foreground font-medium">Save Configuration</Text>
                    </Button>
                </View>
                <DockSpacer />
            </ScrollView>
        </View>
    );
}
