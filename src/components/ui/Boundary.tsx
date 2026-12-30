import { Component, type ErrorInfo, type ReactNode } from 'react';
import { SOLVER_TYPES, useWorkspace } from '../../state/store';
import type { Win } from '../../state/types';
import { TOOLS } from '../../data/tools';
import { isKitType } from '../../kits/meta';

interface Props {
  children: ReactNode;
  /** What shows in place of whatever broke. Nothing, when left out. */
  fallback?: (retry: () => void, error: Error) => ReactNode;
  /** Trying again by itself when this changes (opening the backpack again, picking another background). */
  on?: unknown;
}

/**
 * Keeps one broken part from taking the whole desk with it. Without a boundary,
 * React removes everything on the page when any component throws, and since the
 * desk is saved, reloading would throw again.
 */
export class Boundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UJI: part of the page stopped working.', error, info.componentStack);
  }
  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.on !== this.props.on) this.setState({ error: null });
  }
  retry = () => this.setState({ error: null });
  render() {
    if (this.state.error) return this.props.fallback?.(this.retry, this.state.error) ?? null;
    return this.props.children;
  }
}

/** Around each window's contents: that window says so, and everything else carries on. */
export function ToolBoundary({ win, children }: { win: Win; children: ReactNode }) {
  const bare = TOOLS[win.type].chrome === 'bare';
  // Starting over empties the boxes, so it's only for tools whose contents are one problem.
  const solver = isKitType(win.type) || SOLVER_TYPES.includes(win.type);
  return (
    <Boundary
      fallback={(retry) => (
        <div className="tool-wait" role="alert" data-bare={bare || undefined}>
          <p>{TOOLS[win.type].title} hit a snag. The rest of your desk is fine.</p>
          <div className="tool-wait-row">
            <button type="button" className="btn btn-primary btn-sm" onClick={retry}>
              Try again
            </button>
            {solver && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  useWorkspace.getState().updateData(win.id, (d) => Object.fromEntries(Object.keys(d).map((k) => [k, undefined])));
                  retry();
                }}
              >
                Start it over
              </button>
            )}
            {bare && (
              <button type="button" className="btn btn-sm" onClick={() => useWorkspace.getState().closeWindow(win.id)}>
                Put it away
              </button>
            )}
          </div>
        </div>
      )}
    >
      {children}
    </Boundary>
  );
}

/** Around the whole app, for anything the smaller boundaries didn't catch. */
export function AppBoundary({ children }: { children: ReactNode }) {
  return (
    <Boundary
      fallback={() => (
        <div className="app-snag" role="alert">
          <h1>UJI hit a snag</h1>
          <p>Your desk is saved. Reloading usually fixes it.</p>
          <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      )}
    >
      {children}
    </Boundary>
  );
}
