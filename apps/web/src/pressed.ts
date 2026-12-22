import { openPosts } from './api';

/**
 * Every button that waits for the server shows it, without each page having to say so: the pages already disable the
 * button they are waiting for, and this marks it `aria-busy` while its request is open (ui.css draws the ring).
 * Quick answers never flash: the ring comes after a moment.
 */
export function watchPresses(): void {
  document.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest?.<HTMLButtonElement>('button.btn');
    if (!b || b.hasAttribute('aria-busy')) return;
    setTimeout(() => {
      const waiting = () => b.isConnected && b.disabled && openPosts() > 0;
      if (!waiting()) return;
      b.setAttribute('aria-busy', 'true');
      const id = setInterval(() => {
        if (waiting()) return;
        clearInterval(id);
        b.removeAttribute('aria-busy');
      }, 80);
    }, 220);
  });
}
