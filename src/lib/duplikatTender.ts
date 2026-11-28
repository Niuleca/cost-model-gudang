// Duplikat tender: salin semua kolom tersimpan ke tender baru (kode baru, status draft, versi 1). Dipakai di halaman tender & daftar tender.
import type { SupabaseClient } from '@supabase/supabase-js';

const BUANG = ['id', 'kode', 'created_at', 'updated_at', 'created_by', 'status', 'versi', 'alasan_hasil', 'tanggal_keputusan', 'contoh_publik'];

/** Nama default salinan: "Nippon Indosari" → "Nippon Indosari 1", berikutnya "… 2", dst. */
export async function namaDuplikat(sb: SupabaseClient, customer: string): Promise<string> {
  const dasar = customer.replace(/\s+\d+$/, '').trim();
  const { data } = await sb.from('tenders').select('customer').ilike('customer', `${dasar.replace(/[%_]/g, '')}%`);
  const re = new RegExp(`^${dasar.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+(\\d+)$`, 'i');
  const n = (data ?? []).map((r: { customer: string }) => { const m = String(r.customer).match(re); return m ? Number(m[1]) : 0; });
  return `${dasar} ${Math.max(0, ...n) + 1}`;
}

/** Buat salinan; kembalikan id tender baru atau pesan galat. */
export async function duplikatTender(sb: SupabaseClient, id: string, nama: string): Promise<{ id?: string; error?: string }> {
  const { data: asli, error: e1 } = await sb.from('tenders').select('*').eq('id', id).single();
  if (e1 || !asli) return { error: `Gagal membaca tender: ${e1?.message ?? 'tidak ditemukan'}` };
  const salin: Record<string, unknown> = { ...asli };
  for (const k of BUANG) delete salin[k];
  const kode = `TND-${new Date().toISOString().slice(2, 7).replace('-', '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const { data, error } = await sb.from('tenders').insert({ ...salin, customer: nama.trim() || asli.customer, kode, status: 'draft', versi: 1 }).select('id').single();
  if (error || !data) return { error: `Gagal menduplikat: ${error?.message ?? 'tidak tersimpan'}` };
  return { id: data.id as string };
}
