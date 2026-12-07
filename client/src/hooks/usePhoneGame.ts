import { useEffect, useState } from "react";

/**
 * 📱 The games' phone mode (2026-12-07, the Android app): a touch screen that is small — a phone held upright
 * (narrow) or sideways (low). Tablets and touch laptops keep the normal layout.
 */
const QUERY = "(pointer: coarse) and (max-width: 760px), (pointer: coarse) and (max-height: 500px)";

export function isPhoneGame(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.(QUERY).matches;
}

export function usePhoneGame(): boolean {
  const [phone, setPhone] = useState(isPhoneGame);
  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const on = () => setPhone(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return phone;
}
