/** App lifecycle events. Web: tab visibility. Later: Capacitor App state, and Playables onPause/onResume. */
export interface Lifecycle {
  onPause(callback: () => void): void;
  onResume(callback: () => void): void;
}

export function createWebLifecycle(): Lifecycle {
  const pause: (() => void)[] = [];
  const resume: (() => void)[] = [];
  document.addEventListener('visibilitychange', () => {
    for (const cb of document.hidden ? pause : resume) cb();
  });
  // pagehide fires on mobile Safari when the tab is closed/backgrounded, visibilitychange does not always.
  window.addEventListener('pagehide', () => {
    for (const cb of pause) cb();
  });
  return {
    onPause: (cb) => void pause.push(cb),
    onResume: (cb) => void resume.push(cb),
  };
}
