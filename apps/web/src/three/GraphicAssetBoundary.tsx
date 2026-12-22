import { Component, Suspense, type ReactNode } from 'react';

class MeshFallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** `fallback` when the model is broken, `waiting` (the same if missing) while it loads. */
export function GraphicAsset({ fallback, waiting = fallback, children }: { fallback: ReactNode; waiting?: ReactNode; children: ReactNode }) {
  return (
    <MeshFallback fallback={fallback}>
      <Suspense fallback={waiting}>{children}</Suspense>
    </MeshFallback>
  );
}
