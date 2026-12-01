'use client';
import { useEffect, useState } from 'react';

export type Tema = 'umum' | 'leca' | 'lx';
export const TEMA: { v: Tema; l: string; short: string }[] = [
  { v: 'umum', l: 'Umum', short: 'Umum' },
  { v: 'leca', l: 'Leca', short: 'Leca' },
  { v: 'lx', l: 'LX Pantos', short: 'LX' },
];
const KUNCI = 'leca-tema';

/** Skrip kecil di <head> agar tema terpasang sebelum halaman tampil (tanpa kedip). */
export const SKRIP_TEMA = `try{var t=localStorage.getItem('${KUNCI}');if(t&&t!=='umum')document.documentElement.setAttribute('data-tema',t)}catch(e){}`;

function pasang(t: Tema) {
  if (t === 'umum') document.documentElement.removeAttribute('data-tema');
  else document.documentElement.setAttribute('data-tema', t);
}

export function useTema(): [Tema, (t: Tema) => void] {
  const [tema, setTemaState] = useState<Tema>('umum');
  useEffect(() => {
    let t: Tema = 'umum';
    try { const s = localStorage.getItem(KUNCI); if (s === 'leca' || s === 'lx') t = s; } catch { /* abaikan */ }
    setTemaState(t); pasang(t);
  }, []);
  const setTema = (t: Tema) => {
    setTemaState(t); pasang(t);
    try { localStorage.setItem(KUNCI, t); } catch { /* abaikan */ }
  };
  return [tema, setTema];
}
