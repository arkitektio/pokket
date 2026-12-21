import { AdminScreen, LokList, LokRow } from '@/components/lok/parts';
import { AppsDocument, type ListAppFragment } from '@/lib/lok/api/graphql';
import * as React from 'react';

/** The apps registered with lok, by identifier: each has releases, and each release its clients. */
export default function AppsScreen() {
  return (
    <AdminScreen>
      <LokList<ListAppFragment>
        document={AppsDocument}
        field="apps"
        placeholder="Search apps…"
        renderItem={(app) => <LokRow href={`/team/apps/${app.id}`} title={app.identifier} image={app.logo?.presignedUrl} square />}
        what="apps"
        empty={{ title: 'No apps', description: 'No app was registered yet.' }}
      />
    </AdminScreen>
  );
}
