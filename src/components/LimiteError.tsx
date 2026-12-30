import { Component, type ReactNode } from "react";

/** Si algo falla al dibujar una pantalla, muestra el motivo en vez de dejarla en blanco. */
export default class LimiteError extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main style={{ padding: 24, maxWidth: 520, margin: "40px auto", fontFamily: "system-ui, sans-serif" }}>
        <h1 style={{ fontSize: 20 }}>Algo salió mal</h1>
        <p>Probá recargar la página. Si sigue igual, mandá una captura de este mensaje.</p>
        <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, background: "#f3f4f6", padding: 12, borderRadius: 8 }}>{String(this.state.error.message)}</pre>
        <button type="button" onClick={() => location.reload()} style={{ padding: "10px 18px" }}>Recargar</button>
      </main>
    );
  }
}
