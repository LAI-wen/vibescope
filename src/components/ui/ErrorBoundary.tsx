import { Component, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ display: "grid", placeItems: "center", height: "100vh", padding: "40px 32px", textAlign: "center" }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 500, color: "var(--text)", marginBottom: 8 }}>
              Something went wrong
            </div>
            <div style={{ fontSize: 12, color: "var(--text-faint)", fontFamily: "var(--font-mono)", marginBottom: 20, maxWidth: 480 }}>
              {this.state.error.message}
            </div>
            <button className="btn" onClick={() => this.setState({ error: null })}>
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
