import { useEffect, useState, type ReactNode } from 'react';
import { useMode } from '../appearance/apply';
import { useSmooth } from '../components/ui/Smooth';
import { Slider } from '../components/ui/controls/Slider';
import { SegThumb } from '../components/ui/controls/SegThumb';
import WakeSlider from '../vendor/react-bits/WakeSlider/WakeSlider';
import CometDial from '../vendor/react-bits/CometDial/CometDial';
import FlipCard from '../vendor/react-bits/FlipCard/FlipCard';
import SloshGauge from '../vendor/react-bits/SloshGauge/SloshGauge';
import JellyRadio from '../vendor/react-bits/JellyRadio/JellyRadio';
import ScrubField from '../vendor/react-bits/ScrubField/ScrubField';
import SplitFlapText from '../vendor/react-bits/SplitFlapText/SplitFlapText';

/**
 * The playful controls kits use, in UJI's colours (sources: vendor/SOURCE.md).
 * Each one falls back to a plain control on Lite or when motion is turned
 * down, and everything still works from the keyboard.
 */

/** 1/3 of an hour reads 0.3333, not 0.3333333333333333. */
const tidy = (v: number) => String(Number(v.toPrecision(4)));

/** A slider made of little bars that ripple as you drag. For a number that changes the picture live. */
export function Wave({ label, value, min, max, step = 1, onChange, format = tidy, tone = 'accent' }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string; tone?: 'accent' | 'coral' | 'green' }) {
  const smooth = useSmooth();
  const v = Math.min(max, Math.max(min, value));
  return (
    <div className="kit-wave" data-tone={tone}>
      <span className="kit-wave-label">{label}</span>
      {smooth ? (
        <WakeSlider value={v} min={min} max={max} step={step} onChange={onChange} ariaLabel={label} bars={34} height={34} restHeight={9} gap={3} fillColor={`var(--${tone})`} trackColor="var(--line-strong)" crestColor="var(--surface)" />
      ) : (
        <Slider value={v} min={min} max={max} step={step} onChange={onChange} format={format} aria-label={label} />
      )}
      <output className="kit-wave-value">{format(value)}</output>
    </div>
  );
}

/** A round dial you can spin, for angles. */
export function Dial({ label, value, min = 0, max = 360, step = 1, unit = '°', size = 148, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; unit?: string; size?: number; onChange: (v: number) => void }) {
  const smooth = useSmooth();
  if (!smooth) return <Wave label={label} value={value} min={min} max={max} step={step} onChange={onChange} format={(v) => `${v}${unit}`} />;
  return <CometDial className="kit-dial" label={label} value={value} min={min} max={max} step={step} unit={unit} size={size} sweep={300} accent="var(--accent)" ink="var(--ink)" onChange={onChange} />;
}

/** A card with something on each side: click to turn it over. */
export function Flip({ front, back, width = 132, height = 84, label }: { front: ReactNode; back: ReactNode; width?: number; height?: number; label: string }) {
  const smooth = useSmooth();
  const [over, setOver] = useState(false);
  if (!smooth)
    return (
      <button type="button" className="kit-flip-plain" style={{ width, height }} onClick={() => setOver(!over)} aria-label={`${label}. Turn over.`}>
        {over ? back : front}
      </button>
    );
  return <FlipCard className="kit-flip" front={front} back={back} width={width} height={height} radius={12} background="var(--surface)" color="var(--ink)" shadowOpacity={0.12} tiltMax={8} glareOpacity={0.2} ariaLabel={label} />;
}

/** A theme colour as #rrggbb, for the effects that draw on a canvas and can't read CSS. */
function useHex(css: string): string {
  const mode = useMode();
  const [hex, setHex] = useState('#6c6fd1');
  useEffect(() => {
    const probe = document.createElement('i');
    probe.style.cssText = `position:absolute;visibility:hidden;color:${css}`;
    document.body.append(probe);
    // The palette is written to <html> just after this runs, so look on the next frame.
    const id = requestAnimationFrame(() => {
      const ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      if (ink) {
        ink.fillStyle = getComputedStyle(probe).color;
        ink.fillRect(0, 0, 1, 1);
        setHex(`#${[...ink.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
      }
    });
    return () => { cancelAnimationFrame(id); probe.remove(); };
  }, [css, mode]);
  return hex;
}
/** A tube of liquid at a level from 0 to 100. */
export function Liquid({ value, onChange, color = 'var(--accent)', width = 74, height = 150, unit = '%', label }: { value: number; onChange?: (v: number) => void; color?: string; width?: number; height?: number; unit?: string; label: string }) {
  const smooth = useSmooth();
  const [ink, glass] = [useHex(color), useHex('var(--surface-3)')];
  const v = Math.min(100, Math.max(0, value));
  if (!smooth)
    return (
      <div className="kit-tube" style={{ width, height }} role="img" aria-label={`${label}: ${Math.round(v)}${unit}`}>
        <i style={{ height: `${v}%`, background: color }} />
      </div>
    );
  return <SloshGauge className="kit-slosh" value={v} onChange={onChange} interactive={!!onChange} showValue={false} liquidColor={ink} glassColor={glass} width={width} height={height} radius={14} ticks={5} unit={unit} ariaLabel={label} />;
}

/** A row of chips where the picked one swells and nudges the others. */
export function Chips<T extends string>({ label, value, options, onChange, size = 'sm' }: { label: string; value: T; options: { id: T; label: ReactNode }[]; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  const smooth = useSmooth();
  if (!smooth)
    return (
      <div className="seg seg-wrap" role="radiogroup" aria-label={label}>
        <SegThumb pick={value} />
        {options.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={o.id === value} onClick={() => onChange(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    );
  return <JellyRadio className="kit-jelly" items={options.map((o) => ({ value: o.id, label: o.label }))} value={value} onChange={(v) => onChange(v as T)} size={size} gap={6} radius={10} chipColor="var(--surface-3)" activeColor="var(--accent)" textColor="var(--ink-2)" activeTextColor="var(--on-accent)" ariaLabel={label} />;
}

/** A number you can drag sideways to change, or click and type. */
export function Scrub({ label, value, min, max, step = 1, suffix, onChange }: { label: string; value: number; min: number; max: number; step?: number; suffix?: string; onChange: (v: number) => void }) {
  const smooth = useSmooth();
  if (!smooth)
    return (
      <label className="kit-scrub-plain">
        <span>{label}</span>
        <input className="field" type="number" value={value} min={min} max={max} step={step} onChange={(e) => e.target.value !== '' && onChange(Number(e.target.value))} />
        {suffix}
      </label>
    );
  return <ScrubField className="kit-scrub" label={label} suffix={suffix ?? ''} value={value} min={min} max={max} step={step} size="sm" accent="var(--accent)" chipColor="var(--surface-3)" onChange={onChange} />;
}

/** Letters that flip over one by one, like a departures board. */
export function Flaps({ text, size = 20, tile = 'var(--ink)', ink = 'var(--surface)' }: { text: string; size?: number; tile?: string; ink?: string }) {
  const smooth = useSmooth();
  if (!smooth) return <span className="kit-flaps-plain">{text}</span>;
  return <SplitFlapText className="kit-flaps" text={text} padTo={text.length} loop={false} fontSize={size} tileColor={tile} textColor={ink} tileRadius={4} gap={2} flipDuration={0.24} stagger={0.03} flipsPerChar={3} glare={0.1} />;
}
