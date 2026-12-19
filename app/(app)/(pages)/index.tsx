import { ModulePager } from '@/components/modules/ModulePager';

/**
 * Where every organization starts, and where back at a place's top leads:
 * the frontpage, then a page for each module the organization has, swiped
 * through sideways (`ModulePager`).
 */
export default function HomeScreen() {
  return <ModulePager />;
}
