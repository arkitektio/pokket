import * as React from "react";
import { AppState } from "react-native";

const dayStart = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
};

/**
 * Today (its local midnight), for a page that stays mounted for days: Home
 * does. It turns at midnight, and when the app comes back to the front
 * (timers stand still while it is away).
 */
export function useToday(): Date {
  const [today, setToday] = React.useState(dayStart);
  React.useEffect(() => {
    const read = () => setToday(dayStart());
    const next = new Date(today);
    next.setDate(next.getDate() + 1);
    const timer = setTimeout(read, Math.max(1000, next.getTime() - Date.now() + 1000));
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") read();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [today]);
  return React.useMemo(() => new Date(today), [today]);
}
