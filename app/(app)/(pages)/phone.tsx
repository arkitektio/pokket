import { Redirect } from 'expo-router';

/** The phone's own things are Settings now; an old link still lands there. */
export default function PhoneScreen() {
  return <Redirect href="/settings" />;
}
