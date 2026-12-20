import { isApprovedLink } from '@/lib/app/approval';

/**
 * Links into the app before the router sees them. The one the approval page
 * leaves by (`lib/app/approval`) only brings the app back to the front: no
 * navigation, so a sign-in in progress is not unmounted and cut off. Opened
 * cold (the app was gone meanwhile), it is Home.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (isApprovedLink(path)) return initial ? '/' : '';
  return path;
}
