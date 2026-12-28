import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AppWindow, Check, Dice5, Image, MousePointerClick, Palette as PaletteIcon, Play, RotateCcw, Sparkles, Type, Volume2, VolumeX, Wand2 } from 'lucide-react';
import { useWorkspace } from '../../state/store';
import { resolveTheme } from '../../state/theme';
import { UI_FONTS, uiFontOf } from '../../state/uiFont';
import type { ThemeChoice } from '../../state/types';
import { setAppearance, useAppearance, useMode } from '../../appearance/apply';
import { previewPack } from '../../appearance/effects/sound';
import {
  ACCENTS,
  ANIMS,
  applyLook,
  BACKGROUNDS,
  BUTTONS,
  CLICK_FX,
  DEFAULT_APPEARANCE,
  FINISHES,
  LOOKS,
  lookOf,
  PALETTES,
  paletteMode,
  shuffled,
  SOUNDS,
  TITLE_FONTS,
  TITLE_FX,
  type Appearance,
  type BackgroundId,
  type FinishId,
  type PaletteId,
  type TitleFontId,
} from '../../appearance/model';

const SECTIONS = [
  { id: 'looks', label: 'Looks', icon: Sparkles },
  { id: 'colour', label: 'Colour', icon: PaletteIcon },
  { id: 'background', label: 'Background', icon: Image },
  { id: 'fonts', label: 'Fonts', icon: Type },
  { id: 'finish', label: 'Finish', icon: AppWindow },
  { id: 'buttons', label: 'Buttons', icon: MousePointerClick },
  { id: 'motion', label: 'Motion', icon: Wand2 },
  { id: 'sound', label: 'Sound', icon: Volume2 },
] as const;

/** UJI's own colours, for drawing a thumbnail of the UJI palette whatever the desk shows now. */
const UJI_VARS = {
  light: { '--board': '#faf9f6', '--board-dot': '#dedad1', '--surface': '#ffffff', '--surface-2': '#f7f6f3', '--surface-3': '#efede8', '--line': '#e8e5de', '--line-strong': '#d5d1c7', '--ink': '#24232b', '--ink-3': '#8b8994', '--ink-4': '#b4b2bb', '--accent': '#6d74cf', '--tint-1': '#eeeffb', '--tint-2': '#fbf0b8', '--tint-3': '#f8dcd6', '--tint-4': '#d9efe2', '--pop': '#ff7aa8' },
  dark: { '--board': '#16161b', '--board-dot': '#2b2b34', '--surface': '#1f1f26', '--surface-2': '#26262e', '--surface-3': '#30303a', '--line': '#34343e', '--line-strong': '#464652', '--ink': '#ecebf2', '--ink-3': '#8c8b98', '--ink-4': '#5f5e6b', '--accent': '#8a90ea', '--tint-1': '#2a2c4a', '--tint-2': '#3a3322', '--tint-3': '#3b2521', '--tint-4': '#1d3127', '--pop': '#ff7aa8' },
};

function paletteVars(id: PaletteId, theme: 'light' | 'dark', accent = ''): CSSProperties {
  const p = PALETTES.find((x) => x.id === id)!;
  const vars: Record<string, string> = id === 'uji' ? { ...UJI_VARS[theme] } : { ...p.vars };
  if (accent) vars['--accent'] = accent;
  return vars as CSSProperties;
}

/** A tiny desk in any combination of palette, background, finish and title font. */
function Thumb({ palette, bg, finish, tfont, accent = '', theme, label }: { palette: PaletteId; bg: BackgroundId; finish: FinishId; tfont: TitleFontId; accent?: string; theme: 'light' | 'dark'; label?: string }) {
  return (
    <span className="cz-thumb" data-bg={bg} data-finish={finish} style={paletteVars(palette, paletteMode(palette, theme), accent)} aria-hidden="true">
      <span className="cz-thumb-win cz-thumb-win-a">
        <span className="cz-thumb-bar">
          <span className="cz-tf" data-tfont={tfont}>
            {label ?? 'Graph'}
          </span>
        </span>
        <span className="cz-thumb-line" />
        <span className="cz-thumb-line cz-thumb-line-short" />
        <span className="cz-thumb-btn" />
      </span>
      <span className="cz-thumb-win cz-thumb-win-b">
        <span className="cz-thumb-bar" />
        <span className="cz-thumb-keys">
          <i />
          <i />
          <i />
          <i />
        </span>
      </span>
    </span>
  );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="cz-section" data-section={id} aria-labelledby={`cz-h-${id}`}>
      <header className="cz-section-head">
        <h3 id={`cz-h-${id}`}>{title}</h3>
        {hint && <p className="muted small">{hint}</p>}
      </header>
      {children}
    </section>
  );
}

function Chips<T extends string>({ value, options, onPick, label }: { value: T; options: { id: T; label: string; hint?: string }[]; onPick: (id: T) => void; label: string }) {
  return (
    <div className="seg cz-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} aria-pressed={value === o.id} title={o.hint} onClick={() => onPick(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (on: boolean) => void; label: string; hint: string }) {
  return (
    <button type="button" className="cz-toggle" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="cz-toggle-track">
        <span className="cz-toggle-thumb" />
      </span>
      <span className="cz-toggle-text">
        <span>{label}</span>
        <span className="muted small">{hint}</span>
      </span>
    </button>
  );
}

/** The live specimen: a little window drawn with whatever is picked right now. */
function Specimen({ a, bump }: { a: Appearance; bump: number }) {
  const look = lookOf(a);
  return (
    <div className="cz-stage" data-bump={bump % 2}>
      <div className="cz-spec" key={bump}>
        <div className="win-titlebar cz-spec-bar">
          <h4 className="win-title">Graph paper</h4>
        </div>
        <div className="cz-spec-body">
          <p className="cz-spec-eq">
            y = x<sup>2</sup> − 5x + 6
          </p>
          <div className="cz-spec-row">
            <button type="button" className="btn btn-primary">
              Solve
            </button>
            <button type="button" className="btn">
              Graph it
            </button>
          </div>
          <div className="cz-spec-keys">
            <button type="button" className="calc-key">
              7
            </button>
            <button type="button" className="calc-key key-op">
              +
            </button>
            <button type="button" className="calc-key key-eq">
              =
            </button>
          </div>
        </div>
      </div>
      <span className="cz-stage-tag">{look ? LOOKS.find((l) => l.id === look)!.label : 'Your own mix'}</span>
    </div>
  );
}

export function CustomizeTool() {
  const a = useAppearance();
  const mode = useMode();
  const themeChoice: ThemeChoice = useWorkspace((s) => s.settings.theme) ?? 'light';
  const theme = resolveTheme(themeChoice);
  const font = uiFontOf(useWorkspace((s) => s.settings.font));
  const setSettings = useWorkspace((s) => s.setSettings);
  const main = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string>('looks');
  const [bump, setBump] = useState(0);
  const [rolling, setRolling] = useState(false);
  const look = lookOf(a);

  const change = (patch: Partial<Appearance> | ((x: Appearance) => Appearance)) => {
    setAppearance(patch);
    setBump((b) => b + 1);
  };

  // Which section is in view, for the list on the left.
  useEffect(() => {
    const root = main.current;
    if (!root) return;
    const seen = new Map<string, number>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set((e.target as HTMLElement).dataset.section!, e.intersectionRatio);
        const best = SECTIONS.map((s) => s.id).find((id) => (seen.get(id) ?? 0) > 0.25);
        if (best) setActive(best);
      },
      { root, threshold: [0, 0.25, 0.6, 1] },
    );
    root.querySelectorAll('[data-section]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const jump = (id: string) => {
    const box = main.current;
    const el = box?.querySelector<HTMLElement>(`[data-section="${id}"]`);
    if (el && box) box.scrollTo({ top: el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 4, behavior: 'smooth' });
    setActive(id);
  };

  // Surprise me: flick through a few random desks, then land on one.
  const surprise = () => {
    if (rolling) return;
    setRolling(true);
    let n = 0;
    const roll = () => {
      change((x) => shuffled(x));
      if (++n < 7) window.setTimeout(roll, 70 + n * 22);
      else setRolling(false);
    };
    roll();
  };

  return (
    <div className="cz" data-no-sfx>
      <aside className="cz-side">
        <Specimen a={a} bump={bump} />
        <nav className="cz-nav" aria-label="Customize sections">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className={`cz-nav-item ${active === id ? 'is-on' : ''}`} aria-current={active === id ? 'true' : undefined} onClick={() => jump(id)}>
              <Icon size={15} />
              {label}
            </button>
          ))}
        </nav>
        <div className="cz-side-foot">
          <button type="button" className={`btn btn-primary cz-surprise ${rolling ? 'is-rolling' : ''}`} onClick={surprise}>
            <Dice5 size={16} className="cz-dice" />
            Surprise me
          </button>
          <button
            type="button"
            className="btn btn-quiet cz-reset"
            onClick={() => {
              change({ ...DEFAULT_APPEARANCE, smoothScroll: a.smoothScroll, sound: a.sound === 'off' ? 'off' : 'candy' });
              setSettings({ font: 'dreamdrunk' });
            }}
            title="Everything back to how UJI comes (scrolling and sound stay as they are)"
          >
            <RotateCcw size={14} />
            Back to classic
          </button>
        </div>
      </aside>

      <div className="cz-main" ref={main}>
        <Section id="looks" title="Looks" hint="A whole desk at once. Change any part of it below.">
          <div className="cz-grid cz-grid-looks">
            {LOOKS.map((l) => (
              <button
                key={l.id}
                type="button"
                className={`cz-card cz-look ${look === l.id ? 'is-on' : ''}`}
                aria-pressed={look === l.id}
                onClick={() => {
                  change((x) => applyLook(x, l));
                  setSettings({ font: l.font });
                }}
              >
                <Thumb palette={l.picks.palette} bg={l.picks.background} finish={l.picks.finish} tfont={l.picks.titleFont} theme={theme} />
                <span className="cz-card-label">
                  {l.label}
                  {look === l.id && <Check size={13} />}
                </span>
                <span className="cz-card-hint">{l.blurb}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section id="colour" title="Colour">
          <div className="cz-grid cz-grid-palettes">
            {PALETTES.map((p) => (
              <button key={p.id} type="button" className={`cz-card cz-palette ${a.palette === p.id ? 'is-on' : ''}`} aria-pressed={a.palette === p.id} onClick={() => change({ palette: p.id })} title={p.hint}>
                <span className="cz-swatch" style={paletteVars(p.id, theme)}>
                  {(p.id === 'uji' ? [UJI_VARS[theme]['--board'], UJI_VARS[theme]['--accent'], UJI_VARS[theme]['--ink']] : p.swatch).map((c, i) => (
                    <i key={i} style={{ background: c }} />
                  ))}
                </span>
                <span className="cz-card-label">{p.label}</span>
                <span className="cz-card-hint">{p.mode === 'auto' ? 'Light or dark' : p.mode === 'dark' ? 'Always dark' : 'Always light'}</span>
              </button>
            ))}
          </div>
          {a.palette === 'uji' ? (
            <div className="cz-row">
              <span className="cz-row-label">Light or dark</span>
              <Chips<ThemeChoice>
                label="Light or dark"
                value={themeChoice}
                options={[
                  { id: 'light', label: 'Light' },
                  { id: 'dark', label: 'Dark' },
                  { id: 'dynamic', label: 'By the clock', hint: 'Light by day, dark from 7pm to 6am' },
                ]}
                onPick={(id) => setSettings({ theme: id })}
              />
            </div>
          ) : (
            <p className="muted small cz-note">This palette is always {mode}. Pick UJI to choose light, dark or by the clock.</p>
          )}
          <div className="cz-row">
            <span className="cz-row-label">Accent</span>
            <div className="cz-accents" role="radiogroup" aria-label="Accent colour">
              <button type="button" role="radio" aria-checked={!a.accent} className={`cz-accent cz-accent-auto ${!a.accent ? 'is-on' : ''}`} onClick={() => change({ accent: '' })} title="The palette’s own">
                Auto
              </button>
              {ACCENTS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={a.accent === c} aria-label={c} className={`cz-accent ${a.accent === c ? 'is-on' : ''}`} style={{ background: c }} onClick={() => change({ accent: c })} />
              ))}
              <label className={`cz-accent cz-accent-custom ${a.accent && !ACCENTS.includes(a.accent) ? 'is-on' : ''}`} title="Any colour" style={a.accent && !ACCENTS.includes(a.accent) ? { background: a.accent } : undefined}>
                <input type="color" value={a.accent || '#6d74cf'} onChange={(e) => change({ accent: e.target.value })} aria-label="Any colour" />
              </label>
            </div>
          </div>
          <div className="cz-row">
            <span className="cz-row-label">Corners</span>
            <div className="cz-corners">
              <span className="cz-corner-demo" style={{ borderRadius: `${a.corners ?? 12}px` }} />
              <input type="range" min={0} max={28} value={a.corners ?? 12} onChange={(e) => change({ corners: Number(e.target.value) })} aria-label="Corner roundness" />
              <button type="button" className={`cz-mini-chip ${a.corners == null ? 'is-on' : ''}`} onClick={() => change({ corners: null })} title="Each finish’s own corners">
                Auto
              </button>
            </div>
          </div>
        </Section>

        <Section id="background" title="Background" hint="What sits behind your windows. The moving ones only draw while UJI is on screen.">
          <div className="cz-grid cz-grid-thumbs">
            {BACKGROUNDS.map((b) => (
              <button key={b.id} type="button" className={`cz-card ${a.background === b.id ? 'is-on' : ''}`} aria-pressed={a.background === b.id} onClick={() => change({ background: b.id })} title={b.hint}>
                <Thumb palette={a.palette} accent={a.accent} bg={b.id} finish={a.finish} tfont={a.titleFont} theme={theme} />
                <span className="cz-card-label">{b.label}</span>
              </button>
            ))}
          </div>
          {a.background === 'board' && <DotGridToggle />}
        </Section>

        <Section id="fonts" title="Fonts">
          <div className="cz-sub">Main font</div>
          <div className="cz-grid cz-grid-fonts">
            {UI_FONTS.map((f) => (
              <button key={f.id} type="button" className={`cz-card cz-font ${font === f.id ? 'is-on' : ''}`} aria-pressed={font === f.id} onClick={() => setSettings({ font: f.id })} style={{ fontFamily: `${f.family}, var(--font-ui-fallback)` }}>
                <span className="cz-font-big">Aa</span>
                <span className="cz-font-line">Solve for x, then graph it</span>
                <span className="cz-card-label">{f.label}</span>
              </button>
            ))}
          </div>
          <div className="cz-sub">Window titles</div>
          <div className="cz-grid cz-grid-tfonts">
            {TITLE_FONTS.map((f) => (
              <button key={f.id} type="button" className={`cz-card cz-tfont ${a.titleFont === f.id ? 'is-on' : ''}`} aria-pressed={a.titleFont === f.id} onClick={() => change({ titleFont: f.id })}>
                <span className="cz-tf" data-tfont={f.id}>
                  Graph paper
                </span>
                <span className="cz-card-hint">{f.label}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section id="finish" title="Finish" hint="What windows are made of.">
          <div className="cz-grid cz-grid-thumbs">
            {FINISHES.map((f) => (
              <button key={f.id} type="button" className={`cz-card ${a.finish === f.id ? 'is-on' : ''}`} aria-pressed={a.finish === f.id} onClick={() => change({ finish: f.id })} title={f.hint}>
                <Thumb palette={a.palette} accent={a.accent} bg={a.background} finish={f.id} tfont={a.titleFont} theme={theme} />
                <span className="cz-card-label">{f.label}</span>
                <span className="cz-card-hint">{f.hint}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section id="buttons" title="Buttons" hint="Press them. That’s what they’re here for.">
          <div className="cz-grid cz-grid-feels">
            {BUTTONS.map((b) => (
              <div key={b.id} className={`cz-card cz-feel ${a.buttons === b.id ? 'is-on' : ''}`} onPointerDown={() => a.buttons !== b.id && change({ buttons: b.id })}>
                <div className="cz-feel-try">
                  <button type="button" className="btn btn-primary" data-feel={b.id} tabIndex={-1}>
                    Solve
                  </button>
                  <button type="button" className="calc-key key-eq" data-feel={b.id} tabIndex={-1}>
                    =
                  </button>
                  <button type="button" className="calc-key" data-feel={b.id} tabIndex={-1}>
                    7
                  </button>
                </div>
                <button type="button" className="cz-feel-pick" aria-pressed={a.buttons === b.id} onClick={() => change({ buttons: b.id })}>
                  <span className="cz-card-label">
                    {b.label}
                    {a.buttons === b.id && <Check size={13} />}
                  </span>
                  {b.hint && <span className="cz-card-hint">{b.hint}</span>}
                </button>
              </div>
            ))}
          </div>
        </Section>

        <Section id="motion" title="Motion">
          <div className="cz-row">
            <span className="cz-row-label">Windows</span>
            <Chips label="How windows move" value={a.anim} options={ANIMS} onPick={(id) => change({ anim: id })} />
            <span className="cz-pop-demo" key={`${a.anim}-${bump}`} data-anim-demo={a.anim} aria-hidden="true" />
          </div>
          <div className="cz-row">
            <span className="cz-row-label">Clicks</span>
            <Chips label="Click effect" value={a.clickFx} options={CLICK_FX} onPick={(id) => change({ clickFx: id })} />
          </div>
          <div className="cz-row">
            <span className="cz-row-label">Titles</span>
            <Chips label="Title effect" value={a.titleFx} options={TITLE_FX} onPick={(id) => change({ titleFx: id })} />
          </div>
          <div className="cz-toggles">
            <Toggle on={a.glare} onChange={(v) => change({ glare: v })} label="Shine" hint="A streak of light across buttons as you point at them" />
            <Toggle on={a.smoothScroll} onChange={(v) => change({ smoothScroll: v })} label="Smooth scrolling" hint="The mouse wheel glides and settles instead of jumping" />
          </div>
          <p className="muted small cz-note">Settings → Motion still wins: with reduced motion, nothing here moves.</p>
        </Section>

        <Section id="sound" title="Sound" hint="Little sounds when you press buttons and keys. Click one to hear it.">
          <div className="cz-grid cz-grid-sounds">
            {SOUNDS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`cz-card cz-sound ${a.sound === s.id ? 'is-on' : ''}`}
                aria-pressed={a.sound === s.id}
                onClick={() => {
                  change({ sound: s.id });
                  previewPack(s.id);
                }}
              >
                <span className="cz-sound-icon">{s.id === 'off' ? <VolumeX size={16} /> : <Play size={14} />}</span>
                <span className="cz-card-label">{s.label}</span>
                {s.hint && <span className="cz-card-hint">{s.hint}</span>}
              </button>
            ))}
          </div>
        </Section>
        <p className="muted small cz-end">Saved as you go. Signed in, your desk looks like this on every device.</p>
      </div>
    </div>
  );
}

function DotGridToggle() {
  const grid = useWorkspace((s) => s.settings.grid);
  const setSettings = useWorkspace((s) => s.setSettings);
  return (
    <div className="cz-toggles">
      <Toggle on={grid} onChange={(v) => setSettings({ grid: v })} label="Dot grid" hint="Dots on the whiteboard, like graph paper" />
    </div>
  );
}
