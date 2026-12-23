// Titik masuk halaman.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { ErrorBoundary } from './app/ErrorBoundary';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Elemen #root tidak ditemukan.');

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary
      message="Tekan Coba lagi untuk memuat ulang aplikasi. Simpanan otomatis terakhir akan ditawarkan saat aplikasi terbuka."
      onRetry={() => location.reload()}
    >
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
