import { useEffect, useState, type MutableRefObject } from 'react';
import { zoomView, type Steering } from '../three/walkGround';

/**
 * A joypad on the walk. The sticks steer directly; every button plays the part of a key of the keyboard, so each
 * thing a key can do (now or in the future) works on the pad without writing it twice. The cross moves among the
 * buttons on the screen, like the Tab key, and A presses the one that is lit.
 */
const DEAD = 0.18;
/** Buttons of the "standard" layout: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 back, 9 menu, 10 and 11 the sticks pressed, 12-15 cross. */
const FREE: Record<number, string> = { 0: 'Space', 1: 'ShiftLeft', 2: 'KeyQ', 3: 'KeyE', 4: 'KeyC', 5: 'KeyF', 8: 'KeyM', 9: 'KeyH', 10: 'KeyG', 11: 'KeyT' };
const HANDS: Record<number, string> = { ...FREE, 2: 'KeyJ', 3: 'KeyL', 4: 'KeyK', 5: 'KeyK' };
const BUTTONS = 'button:not([disabled]), a[href], select:not([disabled]), input:not([disabled])';

/** Pushes past the dead middle of a stick, from 0 to 1, keeping its direction. */
export function stick(x: number, y: number): [number, number] {
  const far = Math.hypot(x, y);
  if (far < DEAD) return [0, 0];
  const k = Math.min(1, (far - DEAD) / (0.95 - DEAD)) / far;
  return [x * k, y * k];
}

const pads = () => (navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p?.connected);
/** The pad in use: the first with the layout every browser knows, or just the first. */
const chosen = () => pads().find((p) => p.mapping === 'standard') ?? pads()[0];

function send(type: 'keydown' | 'keyup', code: string) {
  const key = code === 'ShiftLeft' ? 'Shift' : code === 'Escape' ? 'Escape' : '';
  // On the page and not on the lit button: there the space bar would press it instead of jumping.
  document.body.dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true, cancelable: true }));
}
/** The window on top of the island, if there is one. */
const dialog = () => [...document.querySelectorAll<HTMLElement>('[aria-modal=true], [role=alertdialog]')].filter((d) => d.offsetParent !== null || d.getClientRects().length).at(-1);
const shown = (el: HTMLElement) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';

function light(by: number) {
  const box = dialog() ?? document.querySelector<HTMLElement>('.walk-hud');
  if (!box) return;
  const all = [...box.querySelectorAll<HTMLElement>(BUTTONS)].filter(shown);
  const at = all.indexOf(document.activeElement as HTMLElement);
  all[at < 0 ? (by > 0 ? 0 : all.length - 1) : (at + by + all.length) % all.length]?.focus();
}

/** `hands`: the buttons strike, guard and unleash the special move. Returns whether a pad is being used. */
export function usePad(steering: MutableRefObject<Steering>, hands: MutableRefObject<boolean>): { on: boolean; hello: boolean } {
  const [on, setOn] = useState(false);
  const [hello, setHello] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    let last = performance.now();
    let using = false;
    let moved = false;
    const held = new Map<number, string>();
    const drop = () => {
      for (const code of held.values()) send('keyup', code);
      held.clear();
      if (moved) steering.current.x = steering.current.y = 0;
      moved = false;
    };
    const use = (yes: boolean) => {
      if (using === yes) return;
      using = yes;
      root.toggleAttribute('data-pad', yes);
      setOn(yes);
    };
    const press = (i: number) => {
      const box = dialog();
      const lit = document.activeElement as HTMLElement | null;
      const chosen = lit?.matches(BUTTONS) && (box ?? document.querySelector('.walk-hud'))?.contains(lit) ? lit : null;
      if (i >= 12) return light(i === 12 || i === 14 ? -1 : 1);
      if (i === 0 && chosen) return chosen.click();
      if (i === 1 && box) return send('keydown', 'Escape');
      if (box) return;
      if (i === 1 && chosen) return chosen.blur();
      let code = (hands.current ? HANDS : FREE)[i];
      // The same button for "do what is offered here": a door first, then a duel with who is near.
      if (code === 'KeyE' && document.querySelector('.fight-near') && !document.querySelector('.walk-door')) code = 'KeyR';
      // Nothing to open: the hook, if there is something to hold on to.
      else if (code === 'KeyE' && document.querySelector('.walk-hook') && !document.querySelector('.walk-door, .tour-actions')) code = 'KeyX';
      if (!code) return;
      held.set(i, code);
      send('keydown', code);
    };
    const down = new Set<number>();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const pad = document.hasFocus() ? chosen() : undefined;
      if (!pad) return void (down.size && (down.clear(), drop()));
      const s = steering.current;
      const [x, y] = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
      const [rx, ry] = stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
      if (x || y || rx || ry) use(true);
      if (!s.held && (x || y || moved)) {
        s.x = x;
        s.y = -y;
        moved = !!(x || y);
      }
      if (!s.held && (rx || ry)) {
        s.yaw -= rx * dt * 2.8;
        s.pitch = Math.max(-0.05, Math.min(1.25, s.pitch + ry * dt * 1.7));
        s.looked = now;
      }
      const pull = (pad.buttons[6]?.value ?? 0) - (pad.buttons[7]?.value ?? 0);
      if (!s.held && Math.abs(pull) > 0.1) zoomView(s, 1 + pull * dt * 1.6);
      pad.buttons.forEach((b, i) => {
        if (b.pressed === down.has(i)) return;
        if (b.pressed) {
          down.add(i);
          use(true);
          press(i);
        } else {
          down.delete(i);
          const code = held.get(i);
          held.delete(i);
          if (code) send('keyup', code);
        }
      });
    };
    const start = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const joined = () => {
      start();
      setHello(true);
      setTimeout(() => setHello(false), 5000);
    };
    const left = () => {
      if (pads().length) return;
      cancelAnimationFrame(frame);
      frame = 0;
      down.clear();
      drop();
      use(false);
    };
    // A finger, the mouse or a real key: the buttons of the screen come back.
    const other = (e: Event) => e.isTrusted && use(false);
    if (pads().length) start();
    window.addEventListener('gamepadconnected', joined);
    window.addEventListener('gamepaddisconnected', left);
    window.addEventListener('pointerdown', other);
    window.addEventListener('keydown', other);
    return () => {
      cancelAnimationFrame(frame);
      drop();
      root.removeAttribute('data-pad');
      window.removeEventListener('gamepadconnected', joined);
      window.removeEventListener('gamepaddisconnected', left);
      window.removeEventListener('pointerdown', other);
      window.removeEventListener('keydown', other);
    };
  }, [steering, hands]);
  return { on, hello };
}
