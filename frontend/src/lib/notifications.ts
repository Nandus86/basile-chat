const NOTIF_STORAGE_KEY = "basile_notif";

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function getNotificationsEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(NOTIF_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setNotificationsEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(NOTIF_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!notificationsSupported()) return "denied";
  if (Notification.permission === "granted") {
    setNotificationsEnabled(true);
    return "granted";
  }
  const perm = await Notification.requestPermission();
  setNotificationsEnabled(perm === "granted");
  return perm;
}

export function playSoftChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, peak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    playTone(587.33, now, 0.14, 0.045);
    playTone(880, now + 0.09, 0.2, 0.04);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 500);
  } catch {
    /* autoplay policy or unsupported */
  }
}

export async function notifyIncomingMessage({
  title,
  body,
  icon = "/icon-192.png",
}: {
  title: string;
  body: string;
  icon?: string;
}): Promise<void> {
  if (typeof window === "undefined" || !getNotificationsEnabled()) return;

  if (document.visibilityState === "visible") {
    playSoftChime();
    return;
  }

  if (!notificationsSupported() || Notification.permission !== "granted") return;

  const trimmedBody = body.length > 140 ? `${body.slice(0, 137)}...` : body;
  const options: NotificationOptions = {
    body: trimmedBody,
    icon,
    badge: "/icon-192.png",
    tag: "basile-chat",
  };

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, options);
        return;
      }
    }
    const n = new Notification(title, options);
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    /* notification blocked */
  }
}
