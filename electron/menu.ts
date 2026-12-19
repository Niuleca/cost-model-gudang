// Menu aplikasi. Label Bahasa Indonesia; pintasan memakai CmdOrCtrl supaya otomatis
// jadi Cmd di macOS dan Ctrl di Windows.
import { Menu, app, shell, type BrowserWindow, type MenuItemConstructorOptions } from 'electron';
import { CH, type MenuAction } from './ipc';

export function buildMenu(win: BrowserWindow, onAction?: (a: MenuAction) => void): Menu {
  const send = (action: MenuAction): void => {
    if (onAction) onAction(action);
    if (!win.isDestroyed()) win.webContents.send(CH.menu, action);
  };
  const item = (
    label: string,
    action: MenuAction,
    accelerator?: string,
    extra: Partial<MenuItemConstructorOptions> = {},
  ): MenuItemConstructorOptions => ({ label, accelerator, click: () => send(action), ...extra });

  const isMac = process.platform === 'darwin';

  const fileMenu: MenuItemConstructorOptions = {
    label: 'Berkas',
    submenu: [
      item('Proyek Baru', 'new', 'CmdOrCtrl+N'),
      item('Buka…', 'open', 'CmdOrCtrl+O'),
      { type: 'separator' },
      item('Simpan', 'save', 'CmdOrCtrl+S'),
      item('Simpan Sebagai…', 'saveAs', 'CmdOrCtrl+Shift+S'),
      { type: 'separator' },
      item('Ekspor Gambar PNG…', 'exportPng', 'CmdOrCtrl+E'),
      { type: 'separator' },
      isMac ? { role: 'close', label: 'Tutup Jendela' } : { role: 'quit', label: 'Keluar' },
    ],
  };

  const editMenu: MenuItemConstructorOptions = {
    label: 'Edit',
    submenu: [
      item('Urungkan', 'undo', 'CmdOrCtrl+Z'),
      item('Ulangi', 'redo', isMac ? 'Cmd+Shift+Z' : 'Ctrl+Y'),
      { type: 'separator' },
      item('Salin', 'copy', 'CmdOrCtrl+C'),
      item('Tempel', 'paste', 'CmdOrCtrl+V'),
      item('Gandakan', 'duplicate', 'CmdOrCtrl+D'),
      { type: 'separator' },
      item('Hapus', 'delete', 'Delete'),
      item('Pilih Semua', 'selectAll', 'CmdOrCtrl+A'),
    ],
  };

  const viewMenu: MenuItemConstructorOptions = {
    label: 'Tampilan',
    submenu: [
      item('Tampak Atas (2D)', 'view2d', 'CmdOrCtrl+1'),
      item('Tampak 3D', 'view3d', 'CmdOrCtrl+2'),
      { type: 'separator' },
      item('Tampilkan Semua', 'zoomExtents', 'Shift+Z'),
      item('Snap ke Grid', 'toggleGridSnap', 'CmdOrCtrl+G'),
      item('Tampilkan Pallet', 'togglePallets', 'CmdOrCtrl+P'),
      { type: 'separator' },
      { role: 'resetZoom', label: 'Ukuran Asli' },
      { role: 'zoomIn', label: 'Perbesar Tampilan' },
      { role: 'zoomOut', label: 'Perkecil Tampilan' },
      { type: 'separator' },
      { role: 'togglefullscreen', label: 'Layar Penuh' },
      ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' } as MenuItemConstructorOptions]),
    ],
  };

  const modeMenu: MenuItemConstructorOptions = {
    label: 'Mode',
    submenu: [
      item('Layout Gudang', 'modeLayout', 'CmdOrCtrl+Shift+1'),
      item('Modeling', 'modeModel', 'CmdOrCtrl+Shift+2'),
    ],
  };

  const helpMenu: MenuItemConstructorOptions = {
    role: 'help',
    label: 'Bantuan',
    submenu: [
      item('Panduan Singkat', 'help', 'F1'),
      {
        label: 'Folder Data Aplikasi',
        click: () => {
          void shell.openPath(app.getPath('userData'));
        },
      },
    ],
  };

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about', label: `Tentang ${app.name}` },
              { type: 'separator' },
              { role: 'hide', label: `Sembunyikan ${app.name}` },
              { role: 'hideOthers', label: 'Sembunyikan Lainnya' },
              { role: 'unhide', label: 'Tampilkan Semua' },
              { type: 'separator' },
              { role: 'quit', label: `Keluar dari ${app.name}` },
            ],
          } as MenuItemConstructorOptions,
        ]
      : []),
    fileMenu,
    editMenu,
    viewMenu,
    modeMenu,
    helpMenu,
  ];

  return Menu.buildFromTemplate(template);
}
