import { AdminScreen, Initials, LokList } from '@/components/lok/parts';
import { Text } from '@/components/ui/text';
import { UsersDocument, type ListUserFragment } from '@/lib/lok/api/graphql';
import { showPage } from '@/lib/navigation';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/** Every account lok knows, members of this organization or not: an admin's list. */
export default function UsersScreen() {
  return (
    <AdminScreen>
      <LokList<ListUserFragment>
        document={UsersDocument}
        field="users"
        placeholder="Search accounts…"
        renderItem={(user) => {
          const name = [user.firstName, user.lastName].filter(Boolean).join(' ');
          return (
            <Pressable onPress={() => showPage(`/team/members/${user.id}`)} className="flex-row items-center gap-3 border-b border-border px-4 py-2.5 active:bg-muted">
              <Initials name={name || user.username} url={user.avatar} />
              <View className="min-w-0 flex-1">
                <Text numberOfLines={1} className="text-[15px] font-medium text-foreground">
                  {name || user.username}
                </Text>
                <Text numberOfLines={1} className="text-xs text-muted-foreground">
                  {[`@${user.username}`, user.email].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </Pressable>
          );
        }}
        what="accounts"
        empty={{ title: 'No accounts', description: 'Nobody has an account yet.' }}
      />
    </AdminScreen>
  );
}
