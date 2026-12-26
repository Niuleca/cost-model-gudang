// Menangkap mouse/keyboard (komputer utama) dan menirukannya (komputer kedua). Khusus Windows.
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace JembatanPC
{
    static class Native
    {
        public delegate IntPtr HookProc(int code, IntPtr wParam, IntPtr lParam);

        [StructLayout(LayoutKind.Sequential)] public struct POINT { public int x, y; }
        [StructLayout(LayoutKind.Sequential)] public struct MouseHook { public POINT pt; public int mouseData, flags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Sequential)] public struct KeyHook { public int vk, scan, flags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx, dy, mouseData, flags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort vk, scan; public int flags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Explicit)] public struct InputUnion { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
        [StructLayout(LayoutKind.Sequential)] public struct INPUT { public int type; public InputUnion u; }

        [DllImport("user32.dll", SetLastError = true)] public static extern IntPtr SetWindowsHookEx(int id, HookProc proc, IntPtr mod, int thread);
        [DllImport("user32.dll")] public static extern bool UnhookWindowsHookEx(IntPtr hook);
        [DllImport("user32.dll")] public static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr wParam, IntPtr lParam);
        [DllImport("kernel32.dll", CharSet = CharSet.Auto)] public static extern IntPtr GetModuleHandle(string name);
        [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
        [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
        [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] inputs, int size);
        [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vk);
        [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    }

    // Dipasang di thread UI. Callback harus cepat: hanya memasukkan pesan ke antrean.
    sealed class Capture : IDisposable
    {
        readonly Link link;
        readonly bool peerOnRight;
        readonly Native.HookProc mouseProc, keyProc;
        IntPtr mouseHook, keyHook;
        Point park;
        readonly HashSet<int> sentKeys = new HashSet<int>();
        DateTime blockUntil = DateTime.MinValue;

        public bool Remote { get; private set; }
        public Action<bool> OnModeChanged = delegate { };

        public Capture(Link link, bool peerOnRight)
        {
            this.link = link;
            this.peerOnRight = peerOnRight;
            mouseProc = Mouse;
            keyProc = Keyboard;
            var mod = Native.GetModuleHandle(null);
            mouseHook = Native.SetWindowsHookEx(14, mouseProc, mod, 0);
            keyHook = Native.SetWindowsHookEx(13, keyProc, mod, 0);
            if (mouseHook == IntPtr.Zero || keyHook == IntPtr.Zero)
            {
                Dispose();
                throw new Win32Exception(Marshal.GetLastWin32Error());
            }
        }

        static bool ButtonHeld()
        {
            foreach (var vk in new[] { 1, 2, 4, 5, 6 })
                if ((Native.GetAsyncKeyState(vk) & 0x8000) != 0) return true;
            return false;
        }

        void Enter(int y)
        {
            var v = SystemInformation.VirtualScreen;
            var p = Screen.PrimaryScreen.Bounds;
            park = new Point(p.X + p.Width / 2, p.Y + p.Height / 2);
            Remote = true;
            Native.SetCursorPos(park.X, park.Y);
            double ratio = Math.Max(0, Math.Min(1, (y - v.Top) / (double)Math.Max(1, v.Height - 1)));
            link.Send(Msg.Make(Msg.Enter, peerOnRight, ratio));
            OnModeChanged(true);
        }

        // ratio = posisi tinggi kursor saat kembali.
        public void Leave(double ratio)
        {
            if (!Remote) return;
            Remote = false;
            sentKeys.Clear();
            blockUntil = DateTime.UtcNow.AddMilliseconds(300);
            var v = SystemInformation.VirtualScreen;
            int x = peerOnRight ? v.Right - 4 : v.Left + 3;
            Native.SetCursorPos(x, v.Top + (int)(Math.Max(0, Math.Min(1, ratio)) * (v.Height - 1)));
            link.Send(Msg.Make(Msg.Release));
            OnModeChanged(false);
        }

        IntPtr Mouse(int code, IntPtr wParam, IntPtr lParam)
        {
            if (code >= 0)
            {
                var m = (Native.MouseHook)Marshal.PtrToStructure(lParam, typeof(Native.MouseHook));
                if ((m.flags & 1) == 0) // abaikan input tiruan
                {
                    int msg = (int)wParam;
                    if (!Remote)
                    {
                        var v = SystemInformation.VirtualScreen;
                        bool edge = peerOnRight ? m.pt.x >= v.Right - 1 : m.pt.x <= v.Left;
                        if (msg == 0x200 && edge && DateTime.UtcNow > blockUntil && !ButtonHeld())
                        {
                            Enter(m.pt.y);
                            return (IntPtr)1;
                        }
                    }
                    else
                    {
                        if (msg == 0x200)
                        {
                            int dx = m.pt.x - park.X, dy = m.pt.y - park.Y;
                            if (dx != 0 || dy != 0) link.Send(Msg.Make(Msg.Move, dx, dy));
                        }
                        else link.Send(Msg.Make(Msg.Button, msg, (int)(short)(m.mouseData >> 16)));
                        return (IntPtr)1;
                    }
                }
            }
            return Native.CallNextHookEx(mouseHook, code, wParam, lParam);
        }

        IntPtr Keyboard(int code, IntPtr wParam, IntPtr lParam)
        {
            if (code >= 0 && Remote)
            {
                var k = (Native.KeyHook)Marshal.PtrToStructure(lParam, typeof(Native.KeyHook));
                if ((k.flags & 0x10) == 0)
                {
                    if (k.vk == 0x91) // Scroll Lock: tombol darurat untuk kembali
                    {
                        if ((k.flags & 0x80) == 0) Leave(0.5);
                        return (IntPtr)1;
                    }
                    bool up = (k.flags & 0x80) != 0;
                    // Tombol yang sudah ditekan sebelum pindah dilepas secara lokal.
                    if (up && !sentKeys.Remove(k.vk)) return Native.CallNextHookEx(keyHook, code, wParam, lParam);
                    if (!up) sentKeys.Add(k.vk);
                    link.Send(Msg.Make(Msg.Key, k.vk, k.scan, (k.flags & 1) != 0, up));
                    return (IntPtr)1;
                }
            }
            return Native.CallNextHookEx(keyHook, code, wParam, lParam);
        }

        public void Dispose()
        {
            if (mouseHook != IntPtr.Zero) Native.UnhookWindowsHookEx(mouseHook);
            if (keyHook != IntPtr.Zero) Native.UnhookWindowsHookEx(keyHook);
            mouseHook = keyHook = IntPtr.Zero;
            Remote = false;
        }
    }

    // Komputer kedua. Semua dipanggil dari thread penerima.
    sealed class Injector
    {
        readonly Link link;
        readonly Dictionary<int, Native.INPUT> heldKeys = new Dictionary<int, Native.INPUT>();
        readonly HashSet<int> heldButtons = new HashSet<int>();
        bool active, fromRight;

        public Injector(Link link) { this.link = link; }

        public void Handle(byte type, BinaryReader r)
        {
            if (type == Msg.Enter)
            {
                fromRight = r.ReadBoolean(); // true: komputer ini ada di kanan komputer utama
                double ratio = r.ReadDouble();
                var v = SystemInformation.VirtualScreen;
                active = true;
                MoveTo(fromRight ? v.Left + 2 : v.Right - 3, v.Top + (int)(ratio * (v.Height - 1)));
            }
            else if (type == Msg.Move && active)
            {
                int dx = r.ReadInt32(), dy = r.ReadInt32();
                Native.POINT p;
                Native.GetCursorPos(out p);
                var v = SystemInformation.VirtualScreen;
                int x = p.x + dx, y = p.y + dy;
                if (heldButtons.Count == 0 && (fromRight ? x < v.Left : x >= v.Right))
                {
                    active = false;
                    link.Send(Msg.Make(Msg.Leave, (p.y - v.Top) / (double)Math.Max(1, v.Height - 1)));
                    return;
                }
                MoveTo(Math.Max(v.Left, Math.Min(v.Right - 1, x)), Math.Max(v.Top, Math.Min(v.Bottom - 1, y)));
            }
            else if (type == Msg.Button && active) Button(r.ReadInt32(), r.ReadInt32());
            else if (type == Msg.Key && active)
            {
                int vk = r.ReadInt32(), scan = r.ReadInt32();
                bool extended = r.ReadBoolean(), up = r.ReadBoolean();
                var i = new Native.INPUT { type = 1 };
                i.u.ki.vk = (ushort)vk;
                i.u.ki.scan = (ushort)scan;
                i.u.ki.flags = (extended ? 1 : 0) | (up ? 2 : 0);
                if (up) heldKeys.Remove(vk); else heldKeys[vk] = i;
                Send(i);
            }
            else if (type == Msg.Release) { ReleaseAll(); active = false; }
        }

        void Button(int msg, int data)
        {
            var i = new Native.INPUT { type = 0 };
            switch (msg)
            {
                case 0x201: i.u.mi.flags = 0x2; heldButtons.Add(1); break;
                case 0x202: i.u.mi.flags = 0x4; heldButtons.Remove(1); break;
                case 0x204: i.u.mi.flags = 0x8; heldButtons.Add(2); break;
                case 0x205: i.u.mi.flags = 0x10; heldButtons.Remove(2); break;
                case 0x207: i.u.mi.flags = 0x20; heldButtons.Add(3); break;
                case 0x208: i.u.mi.flags = 0x40; heldButtons.Remove(3); break;
                case 0x20B: i.u.mi.flags = 0x80; i.u.mi.mouseData = data; heldButtons.Add(3 + data); break;
                case 0x20C: i.u.mi.flags = 0x100; i.u.mi.mouseData = data; heldButtons.Remove(3 + data); break;
                case 0x20A: i.u.mi.flags = 0x800; i.u.mi.mouseData = data; break;
                case 0x20E: i.u.mi.flags = 0x1000; i.u.mi.mouseData = data; break;
                default: return;
            }
            Send(i);
        }

        static void MoveTo(int x, int y)
        {
            var v = SystemInformation.VirtualScreen;
            var i = new Native.INPUT { type = 0 };
            // MOVE | ABSOLUTE | VIRTUALDESK
            i.u.mi.flags = 0x1 | 0x8000 | 0x4000;
            i.u.mi.dx = (int)(((x - v.Left) * 65536L + 32768) / v.Width);
            i.u.mi.dy = (int)(((y - v.Top) * 65536L + 32768) / v.Height);
            Send(i);
        }

        static void Send(Native.INPUT i)
        {
            Native.SendInput(1, new[] { i }, Marshal.SizeOf(typeof(Native.INPUT)));
        }

        public void ReleaseAll()
        {
            foreach (var k in new List<Native.INPUT>(heldKeys.Values))
            {
                var up = k;
                up.u.ki.flags |= 2;
                Send(up);
            }
            heldKeys.Clear();
            foreach (var b in new List<int>(heldButtons))
                Button(b == 1 ? 0x202 : b == 2 ? 0x205 : b == 3 ? 0x208 : 0x20C, b > 3 ? b - 3 : 0);
        }
    }
}
