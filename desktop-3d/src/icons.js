// Ikon garis sederhana buatan sendiri (24x24, stroke).
const svg = (body) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  select: svg('<path d="M6 3l12 9-5.5 1.2L15 20l-2.6 1-2.6-6.6L6 18z"/>'),
  line: svg('<path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.8" fill="currentColor"/><circle cx="20" cy="5" r="1.8" fill="currentColor"/>'),
  rect: svg('<rect x="4" y="6" width="16" height="12" rx="0.5"/><circle cx="4" cy="6" r="1.5" fill="currentColor"/><circle cx="20" cy="18" r="1.5" fill="currentColor"/>'),
  pushpull: svg('<path d="M4 15l8 4 8-4-8-4z"/><path d="M12 11V3"/><path d="M9 6l3-3 3 3"/>'),
  move: svg('<path d="M12 3v18M3 12h18"/><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>'),
  erase: svg('<path d="M14 4l6 6-9 9H6l-3-3z"/><path d="M9 9l6 6"/><path d="M11 19h9"/>'),
  tape: svg('<path d="M3 16h18v4H3z"/><path d="M6 16v2M9 16v2.8M12 16v2M15 16v2.8M18 16v2"/><path d="M5 11h14M5 11l2-2M5 11l2 2M19 11l-2-2M19 11l-2 2"/>'),
  paint: svg('<path d="M5 11l6-6 7 7-6 6z"/><path d="M11 5L8 2"/><path d="M18 12c1.5 2 2.5 3.5 2.5 4.5a2.5 2.5 0 01-5 0c0-1 1-2.5 2.5-4.5z" fill="currentColor"/>'),
  orbit: svg('<ellipse cx="12" cy="12" rx="9" ry="4"/><path d="M17 6.5l2.3 1.7-1 2.6"/><circle cx="12" cy="12" r="2"/>'),
  pan: svg('<path d="M8 13V6a1.5 1.5 0 013 0v5M11 11V4.5a1.5 1.5 0 013 0V11M14 11V6a1.5 1.5 0 013 0v7c0 4-2.5 7-6 7-2.4 0-3.8-1-5-3l-2.5-4a1.4 1.4 0 012.3-1.6L8 13"/>'),
  zoom: svg('<circle cx="10" cy="10" r="6"/><path d="M15 15l6 6M10 7v6M7 10h6"/>'),
  extents: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="8.5" y="8.5" width="7" height="7"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>'),
  redo: svg('<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 000 10h3"/>'),
  new: svg('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M12 11v6M9 14h6"/>'),
  open: svg('<path d="M3 7h6l2 2h10v10H3z"/><path d="M3 11h18"/>'),
  save: svg('<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>'),
  export: svg('<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 15v6h14v-6"/>'),
  iso: svg('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12L4 7.5M12 12v9"/>'),
  top: svg('<rect x="5" y="5" width="14" height="14"/><path d="M12 9v6M9 12h6"/>'),
  front: svg('<rect x="5" y="7" width="14" height="12"/><path d="M5 7l3-3h14l-3 3"/>'),
  dim: svg('<path d="M4 8v10M20 8v10"/><path d="M4 13h16"/><path d="M2.5 14.5l3-3M18.5 14.5l3-3"/><path d="M9 8.5h6" stroke-width="1.4"/>'),
  parallel: svg('<path d="M4 8l6-4h10l-6 4z"/><path d="M4 8v12h10V8M14 20l6-4V4"/>'),
  side: svg('<path d="M5 7h10v12H5z"/><path d="M15 7l4-3v12l-4 3"/>'),
};
