import { Component, type ReactNode } from 'react';

/**
 * What breaks inside stays inside: a model that does not arrive, a card without 3D, a bug in one window. Without it the whole page goes away.
 * `fallback` takes its place; `onBroken` hears of it once.
 */
export class Guard extends Component<{ fallback?: ReactNode; onBroken?: () => void; children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override componentDidCatch() {
    this.props.onBroken?.();
  }
  override render() {
    return this.state.broken ? (this.props.fallback ?? null) : this.props.children;
  }
}
