using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Threading;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyTitle("JembatanPC")]
[assembly: System.Reflection.AssemblyVersion("2.0.0.0")]

namespace JembatanPC
{
    sealed class MainForm : Form
    {
        const int Port = 45800;
        readonly RadioButton rbMain = new RadioButton(), rbSecond = new RadioButton();
        readonly ComboBox side = new ComboBox();
        readonly TextBox ip = new TextBox(), code = new TextBox();
        readonly Button start = new Button(), send = new Button(), open = new Button();
        readonly Label info = new Label(), status = new Label();
        readonly ListBox log = new ListBox();
        readonly string downloads = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads", "JembatanPC");

        readonly Button browse = new Button(), change = new Button();
        readonly Label shareLabel = new Label();
        readonly CheckBox clip = new CheckBox();
        Browser browser;
        string lastClip;
        volatile string share = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);

        [System.Runtime.InteropServices.DllImport("user32.dll")]
        static extern bool AddClipboardFormatListener(IntPtr window);

        volatile bool running;
        volatile Link link;
        TcpListener listener;
        Capture capture;
        Thread worker;

        MainForm()
        {
            Text = "JembatanPC v2";
            Font = new Font("Segoe UI", 9f);
            AutoScaleDimensions = new SizeF(96, 96);
            AutoScaleMode = AutoScaleMode.Dpi;
            ClientSize = new Size(460, 570);
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            AllowDrop = true;

            Place(rbMain, "Komputer UTAMA (mouse + keyboard dipakai dari sini)", 14, 12, 430, 24);
            Place(rbSecond, "Komputer KEDUA (dikendalikan)", 14, 38, 430, 24);
            Place(new Label(), "Posisi komputer kedua:", 14, 76, 160, 22);
            side.DropDownStyle = ComboBoxStyle.DropDownList;
            side.Items.AddRange(new object[] { "di sebelah KANAN", "di sebelah KIRI" });
            side.SelectedIndex = 0;
            Place(side, null, 180, 72, 180, 24);
            Place(new Label(), "IP komputer kedua:", 14, 108, 160, 22);
            Place(ip, "", 180, 104, 180, 24);
            Place(new Label(), "Kode sambungan:", 14, 140, 160, 22);
            Place(code, "", 180, 136, 180, 24);
            Place(info, "", 14, 168, 432, 38);
            Place(start, "Mulai", 14, 210, 120, 32);
            Place(send, "Kirim file...", 142, 210, 120, 32);
            Place(open, "Folder terima", 270, 210, 120, 32);
            Place(browse, "Lihat file komputer lain...", 14, 248, 248, 32);
            Place(shareLabel, "Folder yang dibagikan: " + share, 14, 292, 340, 36);
            shareLabel.AutoEllipsis = true;
            Place(change, "Ganti...", 366, 290, 80, 28);
            Place(clip, "Bagikan clipboard (copy di sini, paste di sana)", 14, 330, 430, 24);
            clip.Checked = true;
            Place(status, "Belum tersambung", 14, 362, 432, 22);
            status.Font = new Font(Font, FontStyle.Bold);
            Place(log, null, 14, 388, 432, 170);
            log.HorizontalScrollbar = true;

            rbMain.Checked = true;
            rbMain.CheckedChanged += delegate { Refresh2(); };
            start.Click += delegate { if (running) Stop(); else Start(); };
            send.Click += delegate
            {
                using (var d = new OpenFileDialog { Multiselect = true })
                    if (d.ShowDialog(this) == DialogResult.OK) Queue(d.FileNames);
            };
            browse.Click += delegate
            {
                if (link == null) return;
                if (browser == null || browser.IsDisposed) { browser = new Browser(link); browser.Show(); }
                else browser.Activate();
            };
            change.Click += delegate
            {
                using (var d = new FolderBrowserDialog { SelectedPath = share })
                {
                    if (d.ShowDialog(this) != DialogResult.OK) return;
                    share = d.SelectedPath;
                    shareLabel.Text = "Folder yang dibagikan: " + share;
                    var l = link;
                    if (l != null) l.ShareDir = share;
                }
            };
            open.Click += delegate
            {
                Directory.CreateDirectory(downloads);
                System.Diagnostics.Process.Start(downloads);
            };
            DragEnter += delegate(object s, DragEventArgs e)
            {
                if (e.Data.GetDataPresent(DataFormats.FileDrop)) e.Effect = DragDropEffects.Copy;
            };
            DragDrop += delegate(object s, DragEventArgs e) { Queue((string[])e.Data.GetData(DataFormats.FileDrop)); };
            FormClosing += delegate { Stop(); };
            Refresh2();
        }

        void Place(Control c, string text, int x, int y, int w, int h)
        {
            if (text != null) c.Text = text;
            c.SetBounds(x, y, w, h);
            Controls.Add(c);
        }

        static string NewCode()
        {
            const string abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
            var b = new byte[10];
            using (var r = RandomNumberGenerator.Create()) r.GetBytes(b);
            var c = new char[10];
            for (int i = 0; i < 10; i++) c[i] = abc[b[i] % abc.Length];
            return new string(c);
        }

        static string LocalIps()
        {
            var list = new List<string>();
            foreach (var a in Dns.GetHostAddresses(Dns.GetHostName()))
                if (a.AddressFamily == AddressFamily.InterNetwork) list.Add(a.ToString());
            return list.Count == 0 ? "(tidak ada jaringan)" : string.Join("  atau  ", list.ToArray());
        }

        void Refresh2()
        {
            bool main = rbMain.Checked;
            rbMain.Enabled = rbSecond.Enabled = code.Enabled = !running;
            side.Enabled = ip.Enabled = main && !running;
            if (!main && code.Text.Length == 0) code.Text = NewCode();
            info.Text = main
                ? "Isi IP dan kode yang tampil di komputer kedua.\nTombol Scroll Lock = tarik kursor kembali ke komputer ini."
                : "IP komputer ini: " + LocalIps() + "\nMasukkan IP dan kode ini di komputer utama.";
            start.Text = running ? "Berhenti" : "Mulai";
            send.Enabled = browse.Enabled = link != null;
            if (link == null && browser != null) { browser.Close(); browser = null; }
        }

        void Queue(string[] paths)
        {
            var l = link;
            if (l == null) { Log("Belum tersambung"); return; }
            foreach (var p in paths)
            {
                if (File.Exists(p)) l.SendFile(p);
                else Log("Folder belum didukung, kompres ke ZIP dulu: " + Path.GetFileName(p));
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            AddClipboardFormatListener(Handle);
        }

        protected override void WndProc(ref Message m)
        {
            base.WndProc(ref m);
            if (m.Msg == 0x31D) ClipboardChanged(); // WM_CLIPBOARDUPDATE
        }

        void ClipboardChanged()
        {
            var l = link;
            if (l == null || !clip.Checked) return;
            string text;
            try { text = Clipboard.ContainsText() ? Clipboard.GetText() : null; }
            catch (System.Runtime.InteropServices.ExternalException) { return; }
            if (string.IsNullOrEmpty(text) || text == lastClip) return;
            lastClip = text;
            if (System.Text.Encoding.UTF8.GetByteCount(text) > Link.MaxClipboard) { Log("Teks clipboard terlalu besar, tidak dibagikan"); return; }
            l.Send(Msg.Make(Msg.Clipboard, text));
        }

        void ReceiveClipboard(string text)
        {
            if (!clip.Checked || text.Length == 0) return;
            lastClip = text; // supaya tidak dikirim balik
            try { Clipboard.SetDataObject(text, true, 5, 50); }
            catch (System.Runtime.InteropServices.ExternalException) { Log("Clipboard sedang dipakai program lain"); }
        }

        void Ui(Action a)
        {
            if (IsHandleCreated && !IsDisposed) BeginInvoke(a);
        }

        void Log(string s)
        {
            log.Items.Add(DateTime.Now.ToString("HH:mm:ss  ") + s);
            if (log.Items.Count > 200) log.Items.RemoveAt(0);
            log.TopIndex = log.Items.Count - 1;
        }

        void Start()
        {
            bool main = rbMain.Checked;
            string host = ip.Text.Trim(), pass = code.Text.Trim().ToUpperInvariant();
            bool right = side.SelectedIndex == 0;
            if (pass.Length < 8 || (main && host.Length == 0))
            {
                MessageBox.Show(this, "Isi IP dan kode sambungan (minimal 8 karakter).", Text);
                return;
            }
            if (!main)
            {
                try { listener = new TcpListener(IPAddress.Any, Port); listener.Start(); }
                catch (SocketException e) { Log("Tidak bisa membuka port " + Port + ": " + e.Message); return; }
            }
            running = true;
            status.Text = main ? "Menyambung..." : "Menunggu komputer utama...";
            Refresh2();
            var l = listener;
            worker = new Thread(delegate() { Work(main, l, host, pass, right); }) { IsBackground = true };
            worker.Start();
        }

        void Work(bool main, TcpListener server, string host, string pass, bool right)
        {
            var me = Thread.CurrentThread;
            string lastError = null;
            while (running && worker == me)
            {
                Link l = null;
                Injector inj = null;
                try
                {
                    TcpClient tcp = main ? new TcpClient(host, Port) : server.AcceptTcpClient();
                    try { l = new Link(tcp, pass, !main, downloads); }
                    catch { tcp.Close(); throw; }
                    if (!running || worker != me) break;
                    link = l;
                    lastError = null;
                    var current = l;
                    l.ShareDir = share;
                    l.OnStatus = delegate(string s) { Ui(delegate { Log(s); }); };
                    l.OnList = delegate(string path, List<Entry> items)
                    {
                        Ui(delegate { if (browser != null && !browser.IsDisposed) browser.ShowList(path, items); });
                    };
                    if (!main)
                    {
                        inj = new Injector(l);
                        var injector = inj;
                        l.OnMessage = delegate(byte t, BinaryReader r)
                        {
                            if (t != Msg.Clipboard) { injector.Handle(t, r); return; }
                            var text = r.ReadString();
                            Ui(delegate { ReceiveClipboard(text); });
                        };
                    }
                    else
                    {
                        l.OnMessage = delegate(byte t, BinaryReader r)
                        {
                            if (t == Msg.Clipboard)
                            {
                                var text = r.ReadString();
                                Ui(delegate { ReceiveClipboard(text); });
                            }
                            if (t != Msg.Leave) return;
                            double ratio = r.ReadDouble();
                            Ui(delegate { if (capture != null) capture.Leave(ratio); });
                        };
                    }
                    Ui(delegate
                    {
                        if (link != current) return;
                        status.Text = "Tersambung";
                        Log("Tersambung");
                        Refresh2();
                        if (!main) return;
                        try
                        {
                            capture = new Capture(current, right);
                            capture.OnModeChanged = delegate(bool remote)
                            {
                                Ui(delegate { status.Text = remote ? "Mengendalikan komputer kedua" : "Tersambung"; });
                            };
                        }
                        catch (Exception e) { Log("Tidak bisa menangkap mouse/keyboard: " + e.Message); }
                    });
                    l.Run();
                }
                catch (Exception e)
                {
                    if (running && worker == me && e.Message != lastError)
                    {
                        lastError = e.Message;
                        var m = e.Message;
                        Ui(delegate { Log(m); });
                    }
                }
                finally
                {
                    if (inj != null) inj.ReleaseAll();
                    if (l != null) l.Dispose();
                    var gone = l;
                    Ui(delegate
                    {
                        if (gone == null || link != gone) return;
                        link = null;
                        if (capture != null) { capture.Dispose(); capture = null; }
                        status.Text = main ? "Menyambung..." : "Menunggu komputer utama...";
                        Log("Sambungan terputus");
                        Refresh2();
                    });
                }
                Thread.Sleep(1500);
            }
        }

        void Stop()
        {
            running = false;
            worker = null;
            if (capture != null) { capture.Dispose(); capture = null; }
            if (link != null) { link.Dispose(); link = null; }
            if (listener != null) { listener.Stop(); listener = null; }
            status.Text = "Belum tersambung";
            Refresh2();
        }

        [STAThread]
        static void Main()
        {
            bool first;
            using (new Mutex(true, "JembatanPC-v2", out first))
            {
                if (!first) return;
                Native.SetProcessDPIAware();
                Application.EnableVisualStyles();
                Application.Run(new MainForm());
            }
        }
    }
}
