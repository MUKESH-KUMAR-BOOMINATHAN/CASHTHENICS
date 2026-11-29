/** Light vibration feedback on Android. Silent where unsupported or when motion is reduced. */
export function tap(ms = 10) {
  try {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    navigator.vibrate?.(ms);
  } catch {
    /* unsupported */
  }
}

export function success() {
  tap(18);
}

export function celebrate() {
  try {
    navigator.vibrate?.([20, 60, 30]);
  } catch {
    /* unsupported */
  }
}
