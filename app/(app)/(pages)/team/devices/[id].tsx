import { AdminScreen, FormSheet, LokRow, Pill } from '@/components/lok/parts';
import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section } from '@/components/mikro/Facts';
import { useDockAction } from '@/lib/dock';
import { GetDeviceDocument, useUpdateDeviceMutation, type DetailDeviceFragment, type GetDeviceQuery } from '@/lib/lok/api/graphql';
import { useQuery } from '@/lib/lok/funcs';
import { Pencil } from 'lucide-react-native';
import * as React from 'react';
import { View } from 'react-native';

/** Rename the device, from the dock: the name people know it by. */
function Rename({ device }: { device: DetailDeviceFragment }) {
  const [open, setOpen] = React.useState(false);
  const [update] = useUpdateDeviceMutation({ refetchQueries: [GetDeviceDocument] });
  useDockAction({ label: 'Rename', icon: Pencil, run: () => setOpen(true) });
  return (
    <FormSheet
      visible={open}
      title="Rename device"
      fields={[{ key: 'name', label: 'Name', initial: device.name ?? '', required: true }]}
      submitLabel="Save"
      onClose={() => setOpen(false)}
      onSubmit={(values) => update({ variables: { input: { id: device.id, name: values.name.trim() } } })}
    />
  );
}

/** One machine: its groups and the clients signed in on it. */
export default function DeviceScreen() {
  return (
    <DetailPage
      document={GetDeviceDocument}
      query={useQuery}
      screen={AdminScreen}
      pick={(data: GetDeviceQuery) => data.device}
      title={(device) => device.name || device.deviceId}
      what="device"
    >
      {(device) => (
        <>
          <Rename device={device} />
          <Heading title={device.name || device.deviceId} detail={device.nodeId} />
          {device.deviceGroups.length ? (
            <View className="flex-row flex-wrap gap-1.5 px-4 pb-3">
              {device.deviceGroups.map((group) => (
                <Pill key={group.id} label={group.name} />
              ))}
            </View>
          ) : null}
          <FactsCard>
            <Fact label="Device ID" value={device.deviceId} />
            <Fact label="Clients" value={String(device.clientCount)} />
          </FactsCard>
          <Section
            title="Clients on it"
            items={device.clients}
            render={(client) => (
              <LokRow
                key={client.id}
                href={`/team/clients/${client.id}`}
                square
                image={client.release?.logo?.presignedUrl ?? client.release?.app.logo?.presignedUrl}
                title={client.name}
                detail={client.release ? `${client.release.app.identifier} ${client.release.version}` : undefined}
              />
            )}
          />
        </>
      )}
    </DetailPage>
  );
}
