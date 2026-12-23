// Penjaga galat: tanpa ini, satu galat saat menggambar menghapus seluruh layar
// dan yang tersisa hanya latar gelap.
import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  message: string;
  onRetry: () => void;
}

export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="viewwrap">
        <div className="glerror" role="alert">
          <h3>Tampilan berhenti karena galat</h3>
          <p>{this.props.message}</p>
          <button type="button" className="btn" onClick={this.props.onRetry}>
            Coba lagi
          </button>
          <code>{error.message}</code>
        </div>
      </div>
    );
  }
}
