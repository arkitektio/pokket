import { AdminScreen, LokList } from '@/components/lok/parts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { AppsDocument, type ListAppFragment } from '@/lib/lok/api/graphql';
import { AppWindow } from 'lucide-react-native';
import * as React from 'react';

/** The apps registered with lok, by identifier: each has releases, and each release its clients. */
export default function AppsScreen() {
  return (
    <AdminScreen>
      <LokList<ListAppFragment>
        document={AppsDocument}
        field="apps"
        placeholder="Search apps…"
        renderItem={(app) => <MikroRow href={`/team/apps/${app.id}`} icon={AppWindow} title={app.identifier} />}
        what="apps"
        empty={{ title: 'No apps', description: 'No app was registered yet.' }}
      />
    </AdminScreen>
  );
}
