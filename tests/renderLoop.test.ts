import { Ticker, type Application } from 'pixi.js';
import { afterEach, expect, it, vi } from 'vitest';
import { bindRenderLoop } from '../client/renderer/renderLoop.ts';

afterEach(() => vi.unstubAllGlobals());

it('caps the Pixi ticker, defers hidden resizes, and cleans up on unmount', () => {
  const page = Object.assign(new EventTarget(), { hidden: true });
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', new EventTarget());
  let frame: FrameRequestCallback | undefined;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => { frame = undefined; });

  const ticker = new Ticker();
  const resize = vi.fn();
  const app = {
    ticker, start: () => ticker.start(), stop: () => ticker.stop(),
    render: vi.fn(), renderer: { resize }, screen: { width: 800, height: 600 },
  } as unknown as Application;
  const host = { clientWidth: 800, clientHeight: 600 };
  const onFrame = vi.fn((_dtMs: number) => false);
  const profile = vi.fn();
  ticker.add(app.render, app);
  const pause = vi.fn();
  const unbind = bindRenderLoop(app, host as HTMLElement, onFrame, pause, profile);
  const setHidden = (hidden: boolean) => {
    page.hidden = hidden;
    page.dispatchEvent(new Event('visibilitychange'));
  };

  expect(frame).toBeUndefined();
  setHidden(false);
  expect(ticker.maxFPS).toBe(30);
  const start = ticker.lastTime;
  for (let i = 1; i <= 120; i++) frame!(start + i * 1000 / 120);
  expect(onFrame.mock.calls.length).toBeGreaterThanOrEqual(29);
  expect(onFrame.mock.calls.length).toBeLessThanOrEqual(30);
  expect(app.render).toHaveBeenCalledTimes(1);
  expect(profile.mock.lastCall?.[2]).toBe(false);
  onFrame.mockReturnValueOnce(true);
  frame!(start + 1040);
  expect(app.render).toHaveBeenCalledTimes(2);
  expect(profile.mock.lastCall?.[2]).toBe(true);

  setHidden(true);
  expect(pause).toHaveBeenCalledTimes(2);
  expect(frame).toBeUndefined();
  host.clientWidth = 900;
  window.dispatchEvent(new Event('resize'));
  expect(resize).not.toHaveBeenCalled();
  setHidden(false);
  frame!(ticker.lastTime + 35);
  expect(resize).toHaveBeenCalledWith(900, 600);
  expect(app.render).toHaveBeenCalledTimes(3);
  expect(onFrame.mock.lastCall?.[0]).toBeCloseTo(35);

  unbind();
  setHidden(true);
  setHidden(false);
  expect(frame).toBeUndefined();
  expect(pause).toHaveBeenCalledTimes(2);
  expect(ticker.count).toBe(0);
});
