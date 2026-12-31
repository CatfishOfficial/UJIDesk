import { useEffect, useState, type ComponentType } from 'react';

/**
 * A tool whose code is fetched the first time its window opens, which keeps the
 * first load of UJI small. The installed app keeps every file for offline use,
 * so there it opens straight away. If the file can't be fetched (no internet, or
 * UJI was updated while this tab stayed open), the window says so.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>, Wait: ComponentType = Loading): ComponentType<P> {
  let got: ComponentType<P> | undefined;
  let going: Promise<ComponentType<P>> | undefined;
  const fetchIt = () =>
    (going ??= load().then(
      (c) => (got = c),
      (e) => {
        going = undefined;
        throw e;
      },
    ));
  return function Later(props: P) {
    const [state, setState] = useState<'wait' | 'ready' | 'failed'>(got ? 'ready' : 'wait');
    useEffect(() => {
      if (state !== 'wait') return;
      let live = true;
      fetchIt().then(
        () => live && setState('ready'),
        () => live && setState('failed'),
      );
      return () => {
        live = false;
      };
    }, [state]);
    if (got) {
      const Tool = got;
      return <Tool {...props} />;
    }
    return state === 'failed' ? <LoadFailed onRetry={() => setState('wait')} /> : <Wait />;
  };
}

export const Loading = () => (
  <div className="tool-wait" aria-busy="true">
    <span className="landing-pad-dots">
      <i />
      <i />
      <i />
    </span>
  </div>
);

export const LoadFailed = ({ onRetry }: { onRetry: () => void }) => (
  <div className="tool-wait" role="alert">
    <p>This tool didn’t load. Check the internet connection, then try again. If that doesn’t help, reload UJI: your desk is saved.</p>
    <div className="tool-wait-row">
      <button type="button" className="btn btn-primary btn-sm" onClick={onRetry}>
        Try again
      </button>
      <button type="button" className="btn btn-sm" onClick={() => location.reload()}>
        Reload UJI
      </button>
    </div>
  </div>
);
