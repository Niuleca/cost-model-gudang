// Panduan singkat di dalam aplikasi (F1). Offline, jadi tidak ada tautan keluar.
import { X } from 'lucide-react';
import { TOOLS_BY_MODE, TOOL_INFO, type AppMode } from './uiStore';

export function HelpDialog({ mode, onClose }: { mode: AppMode; onClose: () => void }) {
  return (
    <div className="overlay" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-label="Panduan singkat">
        <button type="button" className="iconbtn dialogclose" onClick={onClose} aria-label="Tutup">
          <X size={16} />
        </button>
        <h2>Panduan singkat</h2>
        <p>Satuan milimeter. Boleh mengetik “12 m” atau “1,5m” di kotak isian mana pun.</p>

        <h4>Alur kerja Layout Gudang</h4>
        <table className="keytable">
          <tbody>
            <tr>
              <td>1. Dinding</td>
              <td>Gambar batas gudang dan tutup dengan Enter. Dinding tertutup inilah yang dipakai menghitung luas.</td>
            </tr>
            <tr>
              <td>2. Kolom &amp; area</td>
              <td>Taruh kolom penyangga dan area staging inbound/outbound.</td>
            </tr>
            <tr>
              <td>3. Rack</td>
              <td>Atur bay, level, dan pallet per bay-level di panel kanan, lalu klik di gambar.</td>
            </tr>
            <tr>
              <td>4. Statistik</td>
              <td>Buka tab Statistik: posisi pallet, utilisasi lantai, utilisasi tinggi, dan peringatan layout.</td>
            </tr>
          </tbody>
        </table>

        <h4>Alat mode {mode === 'layout' ? 'Layout Gudang' : 'Modeling'}</h4>
        <table className="keytable">
          <tbody>
            {TOOLS_BY_MODE[mode].map((id) => (
              <tr key={id}>
                <td>
                  {TOOL_INFO[id].label} ({TOOL_INFO[id].key})
                </td>
                <td>{TOOL_INFO[id].hint}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h4>Tetikus</h4>
        <table className="keytable">
          <tbody>
            <tr>
              <td>Scroll</td>
              <td>Perbesar / perkecil pada posisi kursor.</td>
            </tr>
            <tr>
              <td>Tombol tengah</td>
              <td>Geser tampilan.</td>
            </tr>
            <tr>
              <td>Klik kanan seret</td>
              <td>Putar pandangan di tampak 3D, geser di tampak atas.</td>
            </tr>
            <tr>
              <td>Shift (ditahan)</td>
              <td>Kunci sumbu X atau Y saat menggambar.</td>
            </tr>
          </tbody>
        </table>

        <h4>Papan ketik</h4>
        <table className="keytable">
          <tbody>
            <tr>
              <td>Ketik angka</td>
              <td>Panjang segmen atau tinggi tarikan yang pasti, lalu Enter.</td>
            </tr>
            <tr>
              <td>Enter</td>
              <td>Selesaikan dinding atau bidang yang sedang digambar.</td>
            </tr>
            <tr>
              <td>Esc</td>
              <td>Batalkan gambar yang sedang berjalan.</td>
            </tr>
            <tr>
              <td>Ctrl/Cmd + Z</td>
              <td>Urungkan. Ulangi: Ctrl+Y di Windows, Cmd+Shift+Z di Mac.</td>
            </tr>
            <tr>
              <td>Ctrl/Cmd + 1 / 2</td>
              <td>Tampak atas / tampak 3D.</td>
            </tr>
            <tr>
              <td>Shift + Z</td>
              <td>Tampilkan semua objek.</td>
            </tr>
            <tr>
              <td>Delete</td>
              <td>Hapus objek terpilih.</td>
            </tr>
          </tbody>
        </table>

        <h4>Catatan</h4>
        <p style={{ marginBottom: 0 }}>
          Aplikasi ini bekerja sepenuhnya tanpa internet. Pekerjaan disimpan otomatis setiap beberapa detik, tapi
          tetap simpan ke berkas .gudang3d sendiri supaya aman.
        </p>
      </div>
    </div>
  );
}
