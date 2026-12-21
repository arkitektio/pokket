import type { PageAction } from '@/lib/pageContext';
import type { BlokTravel } from '@/lib/rekuest/travel/useBlokTravel';
import { History, Radio } from 'lucide-react-native';

/** The history bar, as the dock offers it: open it to see `what` as it was, close it to go back to live. */
export const historyAction = (travel: BlokTravel, what: string): PageAction => ({
  key: 'history',
  label: travel.open ? 'Back to live' : 'History',
  short: travel.open ? 'Live' : 'History',
  description: travel.open ? 'And hide the history bar' : `Show this ${what} as it was at an earlier time`,
  icon: travel.open ? Radio : History,
  run: travel.toggle,
});
