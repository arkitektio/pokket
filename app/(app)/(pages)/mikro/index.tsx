import { RecentData } from '@/components/mikro/home/RecentData';
import { MikroScreen } from '@/components/mikro/states';
import { ModuleHomeHeader } from '@/components/navigation/ModuleHome';
import * as React from 'react';

/**
 * Mikro's front door, the same as its page of Home: the newest data, with
 * its filters in the dock's tray. Its other pages are in the tray too.
 */
export default function MikroScreenHome() {
  return (
    <MikroScreen>
      <RecentData header={<ModuleHomeHeader moduleKey="mikro" description="Your images, the files they came from, and everything else you brought in." />} shown />
    </MikroScreen>
  );
}
