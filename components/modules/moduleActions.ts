import { CalendarPlus, CirclePlay, Database, Inbox, Landmark, MapPinned, MessageCircle, Network, Phone, Play, Settings } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

/**
 * What a module's page on Home puts at the dock's right: the one thing it is
 * mostly opened for. A page of the module, opened over Home (back returns).
 * Home's own first page has the account there instead.
 */
export const MODULE_ACTIONS: Record<string, { label: string; icon: LucideIcon; route: string }> = {
  mail: { label: 'Inbox', icon: Inbox, route: '/mail' },
  bank: { label: 'Overview', icon: Landmark, route: '/bank' },
  tasks: { label: 'Run', icon: Play, route: '/actions' },
  calendar: { label: 'Plan', icon: CalendarPlus, route: '/calendar?plan=1' },
  streams: { label: 'Go live', icon: CirclePlay, route: '/stream/start' },
  calls: { label: 'Calls', icon: Phone, route: '/calls' },
  chat: { label: 'Rooms', icon: MessageCircle, route: '/alpaka' },
  mikro: { label: 'Data', icon: Database, route: '/mikro/arraydatasets' },
  knowledge: { label: 'Explore', icon: Network, route: '/mikro/entities' },
  lokate: { label: 'Backup', icon: MapPinned, route: '/lokate' },
  settings: { label: 'Settings', icon: Settings, route: '/settings' },
};

