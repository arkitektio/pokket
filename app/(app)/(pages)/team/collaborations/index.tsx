import { LokList, LokScreen, relative } from '@/components/lok/parts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { CollaborationsDocument, type CollaborationFragment } from '@/lib/lok/api/graphql';
import { Handshake } from 'lucide-react-native';
import * as React from 'react';

/** What guests are let in to: each collaboration is shared by links, on every service of the organization. */
export default function CollaborationsScreen() {
  return (
    <LokScreen>
      <LokList<CollaborationFragment>
        document={CollaborationsDocument}
        field="collaborations"
        placeholder="Search collaborations…"
        renderItem={(collaboration) => (
          <MikroRow
            href={`/team/collaborations/${collaboration.lokId}`}
            icon={Handshake}
            title={collaboration.name}
            detail={[collaboration.description, collaboration.createdBy?.username, relative(collaboration.createdAt)].filter(Boolean).join(' · ')}
          />
        )}
        what="collaborations"
        empty={{ title: 'No collaborations', description: 'A collaboration lets guests in to some of the organization’s work. None were made yet.' }}
      />
    </LokScreen>
  );
}
