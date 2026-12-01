// Keeps one part of the page that fails to draw from blanking the rest: React unmounts the whole
// app on an error no boundary catches (council reliability 1). SideValue puts one around each side
// value, and App one around each page.
import { Component, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Shown in place of the children once they have thrown while drawing. */
  fallback: ReactNode;
  /** A new value draws the children again (a new side value, a new route). */
  resetKey: string;
}

interface ErrorBoundaryState {
  failed: boolean;
  resetKey: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false, resetKey: this.props.resetKey };

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: ErrorBoundaryProps, state: ErrorBoundaryState): Partial<ErrorBoundaryState> | null {
    return props.resetKey === state.resetKey ? null : { failed: false, resetKey: props.resetKey };
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
