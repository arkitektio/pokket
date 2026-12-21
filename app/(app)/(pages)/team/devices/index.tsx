import { AdminScreen, LokList } from '@/components/lok/parts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { BrowseDevicesDocument, type BrowseDeviceFragment } from '@/lib/lok/api/graphql';
import { Cpu } from 'lucide-react-native';
import * as React from 'react';

/** The machines apps run on (compute nodes), with their groups and how many clients each has. */
export default function DevicesScreen() {
  return (
    <AdminScreen>
      <LokList<BrowseDeviceFragment>
        document={BrowseDevicesDocument}
        field="devices"
        placeholder="Search devices…"
        renderItem={(device) => (
          <MikroRow
            href={`/team/devices/${device.id}`}
            icon={Cpu}
            title={device.name || device.deviceId}
            detail={[...device.deviceGroups.map((group) => group.name), `${device.clientCount} ${device.clientCount === 1 ? 'client' : 'clients'}`].join(' · ')}
          />
        )}
        what="devices"
        empty={{ title: 'No devices', description: 'No machine has signed in an app yet. Set one up from Settings › Provision.' }}
      />
    </AdminScreen>
  );
}
