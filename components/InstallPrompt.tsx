"use client";
import { useEffect, useState } from "react";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Registers the service worker and offers to install the app (Android button, iPhone instructions). */
export default function InstallPrompt() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
    let dismissed = false;
    try { dismissed = localStorage.getItem("sa-install-dismissed") === "1"; } catch {}
    if (standalone || dismissed) return;

    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as BIPEvent); setHidden(false); };
    addEventListener("beforeinstallprompt", onPrompt);
    const ua = navigator.userAgent;
    if (/iphone|ipad|ipod/i.test(ua) && /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua)) { setIos(true); setHidden(false); }
    const onInstalled = () => setHidden(true);
    addEventListener("appinstalled", onInstalled);
    return () => { removeEventListener("beforeinstallprompt", onPrompt); removeEventListener("appinstalled", onInstalled); };
  }, []);

  const dismiss = () => { setHidden(true); try { localStorage.setItem("sa-install-dismissed", "1"); } catch {} };
  if (hidden) return null;

  return (
    <div className="install" role="dialog" aria-label="Install the app">
      <img src="/icons/icon-192.png" alt="" width={40} height={40} />
      <div className="itxt">
        <b>Get the Startup Atlas app</b>
        {ios
          ? <span>Tap <svg viewBox="0 0 24 24" aria-label="Share"><path d="M12 3v12M7 8l5-5 5 5M5 13v7h14v-7" /></svg> Share, then <b>Add to Home Screen</b>.</span>
          : <span>Install it on your phone. It opens full screen and works offline.</span>}
      </div>
      {!ios && evt && <button className="pri sm" onClick={async () => { await evt.prompt(); await evt.userChoice; setHidden(true); }}>Install</button>}
      <button className="x" onClick={dismiss} aria-label="Dismiss">×</button>
    </div>
  );
}
