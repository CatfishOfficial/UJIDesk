import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, Moon, Snowflake, Sun } from 'lucide-react';
import { useWorkspace } from '../state/store';
import { TIPS, tipText } from '../data/tips';
import { UJI_LOGO } from '../terminal/commands/fun';
import { RollingNumber } from '../components/ui/controls/RollingNumber';
import { clockParts, dateLine, screensaverOf, skyOf, TITLES, type ScreensaverSettings, type Sky } from './model';
import { weatherNow, type Reading } from './weather';

/** Start it now (Customize's "Try it"). */
export const startScreensaver = () => window.dispatchEvent(new Event('uji:screensaver'));

const FADE_OUT_MS = 700;
/** Right after it starts, small movements don't count (the hand that just clicked "Try it"). */
const GRACE_MS = 900;
const TIP_MS = 10000;

/**
 * Watches for a while with no mouse, keys or touch, then dims the desk behind a grey veil
 * with the clock, the weather and a tip on the left. Any movement fades it away again,
 * and the key or click that woke it doesn't go through to the desk.
 */
export function Screensaver() {
  const ss = screensaverOf(useWorkspace((s) => s.settings.screensaver));
  const [phase, setPhase] = useState<'off' | 'on' | 'leaving'>('off');
  const since = useRef(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    let idle = 0;
    let leave = 0;
    const start = () => {
      if (phaseRef.current !== 'off' || document.hidden) return;
      since.current = performance.now();
      setPhase('on');
    };
    const arm = () => {
      window.clearTimeout(idle);
      if (ss.wait > 0) idle = window.setTimeout(start, ss.wait * 60 * 1000);
    };
    const wake = (e: Event) => {
      if (phaseRef.current === 'off') return arm();
      if (phaseRef.current !== 'on') return;
      // The wake-up press shouldn't type or click anything.
      if (e.type === 'keydown' || e.type === 'pointerdown') {
        e.preventDefault();
        e.stopPropagation();
      }
      if (performance.now() - since.current < GRACE_MS && e.type === 'pointermove') return;
      setPhase('leaving');
      leave = window.setTimeout(() => {
        setPhase('off');
        arm();
      }, FADE_OUT_MS);
    };
    const opts = { capture: true, passive: false } as const;
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach((t) => window.addEventListener(t, wake, opts));
    const onVisible = () => !document.hidden && arm();
    document.addEventListener('visibilitychange', onVisible);
    const now = () => {
      start();
      since.current = performance.now();
    };
    window.addEventListener('uji:screensaver', now);
    arm();
    return () => {
      window.clearTimeout(idle);
      window.clearTimeout(leave);
      events.forEach((t) => window.removeEventListener(t, wake, opts));
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('uji:screensaver', now);
    };
  }, [ss.wait]);

  if (phase === 'off') return null;
  return createPortal(
    <div className={`saver ${phase === 'leaving' ? 'is-leaving' : ''}`} role="dialog" aria-label="Screensaver. Move the mouse or press a key to come back.">
      <Face ss={ss} />
    </div>,
    document.body,
  );
}

const SKY_ICON: Record<Sky, typeof Sun> = { clear: Sun, partly: CloudSun, cloudy: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: Snowflake, storm: CloudLightning };

function Face({ ss }: { ss: ScreensaverSettings }) {
  const [now, setNow] = useState(() => new Date());
  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length));
  const [weather, setWeather] = useState<Reading | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    const u = window.setInterval(() => setTip((i) => i + 1), TIP_MS);
    return () => {
      window.clearInterval(t);
      window.clearInterval(u);
    };
  }, []);
  useEffect(() => {
    if (!ss.weather) return;
    let live = true;
    void weatherNow().then((r) => live && setWeather(r));
    return () => {
      live = false;
    };
  }, [ss.weather]);

  const { time, period } = clockParts(now);
  const font = TITLES.find((t) => t.id === ss.title)?.font;
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const words = tipText(tip, mac).split(' ');
  const sky = weather ? skyOf(weather.code) : null;
  const SkyIcon = sky ? (sky.sky === 'clear' && !weather!.day ? Moon : SKY_ICON[sky.sky]) : null;

  return (
    <div className="saver-face" data-title={ss.title}>
      {ss.title === 'ascii' ? (
        <pre className="saver-ascii saver-shine" aria-label="UJI">
          {UJI_LOGO}
        </pre>
      ) : (
        <h1 className="saver-name saver-shine" style={{ fontFamily: `${font}, var(--font-ui)` }}>
          UJI <span className="saver-desk">Desk</span>
        </h1>
      )}
      <div className="saver-clock">
        <RollingNumber value={time} />
        {period && <span className="saver-period">{period}</span>}
      </div>
      <p className="saver-date">
        {dateLine(now)}
        {weather && SkyIcon && sky && (
          <span className="saver-weather">
            <SkyIcon size="1.1em" strokeWidth={2.2} aria-hidden="true" />
            {weather.temp}°{weather.unit} · {sky.words}
          </span>
        )}
      </p>
      <div className="saver-tip">
        <span className="saver-tip-label">Tip</span>
        <p key={tip} className="saver-tip-text">
          {words.map((w, i) => (
            <span key={i} style={{ animationDelay: `${i * 40}ms` }}>
              {w}{' '}
            </span>
          ))}
        </p>
      </div>
      <p className="saver-wake">Move the mouse to come back</p>
    </div>
  );
}
