import type { Application, Ticker } from 'pixi.js';

/** Bind only the studio's private Pixi ticker to page visibility. */
export function bindRenderLoop(
  app: Application,
  host: HTMLElement,
  onFrame: (dtMs: number) => boolean,
  onPause: () => void,
  profile?: (updateMs: number, renderMs: number, drawn: boolean) => void,
): () => void {
  // Own the draw call so timings cover both simulation and Pixi submission.
  app.ticker.remove(app.render, app);
  // Pixi's resizeTo plugin renders immediately, bypassing the ticker's FPS cap.
  let resizePending = true;
  let forceDraw = true;
  const requestResize = () => { resizePending = true; };
  const update = (ticker: Ticker) => {
    if (resizePending) {
      resizePending = false;
      const { clientWidth: width, clientHeight: height } = host;
      if (width && height && (app.screen.width !== width || app.screen.height !== height)) {
        app.renderer.resize(width, height);
        forceDraw = true;
      }
    }
    const start = profile ? performance.now() : 0;
    const drawn = onFrame(ticker.deltaMS) || forceDraw;
    forceDraw = false;
    const updated = profile ? performance.now() : 0;
    if (drawn) app.render();
    profile?.(updated - start, performance.now() - updated, drawn);
  };
  const syncVisibility = () => {
    if (document.hidden) {
      app.stop();
      onPause();
    } else {
      requestResize();
      forceDraw = true;
      app.start();
    }
  };

  app.ticker.maxFPS = 30;
  app.ticker.add(update);
  window.addEventListener('resize', requestResize);
  document.addEventListener('visibilitychange', syncVisibility);
  syncVisibility();

  return () => {
    document.removeEventListener('visibilitychange', syncVisibility);
    window.removeEventListener('resize', requestResize);
    app.stop();
    app.ticker.remove(update);
  };
}
