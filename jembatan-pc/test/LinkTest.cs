using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Threading;
using JembatanPC;

class LinkTest
{
    static void Check(bool ok, string name)
    {
        Console.WriteLine((ok ? "LULUS  " : "GAGAL  ") + name);
        if (!ok) Environment.ExitCode = 1;
    }

    static void Pair(string p1, string p2, string dir, out Link a, out Link b, out Exception error)
    {
        var server = new TcpListener(IPAddress.Loopback, 0);
        server.Start();
        Link la = null, lb = null;
        Exception err = null;
        var t = new Thread(delegate()
        {
            var c = server.AcceptTcpClient();
            try { la = new Link(c, p1, true, Path.Combine(dir, "a")); }
            catch (Exception e) { err = e; c.Close(); }
        });
        t.Start();
        var tcp = new TcpClient("127.0.0.1", ((IPEndPoint)server.LocalEndpoint).Port);
        try { lb = new Link(tcp, p2, false, Path.Combine(dir, "b")); }
        catch (Exception e) { err = e; tcp.Close(); }
        t.Join();
        server.Stop();
        a = la; b = lb; error = err;
    }

    static void Main()
    {
        var dir = Path.Combine(Path.GetTempPath(), "jpc-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        Link a, b;
        Exception err;

        Pair("KODEBENAR1", "KODESALAH1", dir, out a, out b, out err);
        Check(err != null && (a == null || b == null), "kode salah ditolak");

        Pair("KODEBENAR1", "KODEBENAR1", dir, out a, out b, out err);
        Check(err == null, "kode benar tersambung");
        int moves = 0, sum = 0;
        var done = new ManualResetEvent(false);
        a.OnMessage = delegate(byte t, BinaryReader r)
        {
            if (t != Msg.Move) return;
            sum += r.ReadInt32();
            if (++moves == 1000) done.Set();
        };
        var ta = new Thread(delegate() { try { a.Run(); } catch (Exception) { } });
        var tb = new Thread(delegate() { try { b.Run(); } catch (Exception) { } });
        ta.Start(); tb.Start();

        var data = new byte[5 * 1024 * 1024 + 123];
        using (var r = RandomNumberGenerator.Create()) r.GetBytes(data);
        var src = Path.Combine(dir, "data uji.bin");
        File.WriteAllBytes(src, data);
        var empty = Path.Combine(dir, "kosong.txt");
        File.WriteAllBytes(empty, new byte[0]);
        b.SendFile(src); b.SendFile(src); b.SendFile(empty); a.SendFile(src);
        for (int i = 0; i < 1000; i++) b.Send(Msg.Make(Msg.Move, i, 0));
        Check(done.WaitOne(10000) && sum == 499500, "1000 pesan mouse sampai utuh");

        var got = new[] { "a/data uji.bin", "a/data uji (2).bin", "b/data uji.bin" };
        var until = DateTime.UtcNow.AddSeconds(30);
        while (DateTime.UtcNow < until && !(File.Exists(Path.Combine(dir, got[1])) && File.Exists(Path.Combine(dir, got[2]))
               && File.Exists(Path.Combine(dir, "a/kosong.txt")))) Thread.Sleep(100);
        foreach (var g in got)
        {
            var p = Path.Combine(dir, g);
            Check(File.Exists(p) && Convert.ToBase64String(File.ReadAllBytes(p)) == Convert.ToBase64String(data), "file identik: " + g);
        }
        Check(File.Exists(Path.Combine(dir, "a/kosong.txt")), "file kosong");
        Check(Link.SafeName("..\\..\\Windows\\x.exe") == "x.exe" && Link.SafeName("../../etc/passwd") == "passwd"
              && Link.SafeName("..") == "file" && Link.SafeName("a:b?.txt") == "a_b_.txt", "nama file berbahaya dibersihkan");

        var shared = Path.Combine(dir, "bagi");
        Directory.CreateDirectory(Path.Combine(shared, "sub"));
        for (int i = 0; i < 300; i++) File.WriteAllText(Path.Combine(shared, "sub", "berkas " + i + ".txt"), "isi " + i);
        File.WriteAllText(Path.Combine(dir, "rahasia.txt"), "x");
        a.ShareDir = shared;
        System.Collections.Generic.List<Entry> list = null;
        var listed = new AutoResetEvent(false);
        b.OnList = delegate(string p, System.Collections.Generic.List<Entry> e) { list = e; listed.Set(); };
        b.RequestList("");
        Check(listed.WaitOne(5000) && list.Count == 1 && list[0].IsFolder && list[0].Name == "sub", "daftar folder utama");
        b.RequestList("sub");
        Check(listed.WaitOne(5000) && list.Count == 300, "daftar 300 file");
        b.RequestList("..");
        Check(listed.WaitOne(5000) && list.Count == 0, "daftar di luar folder ditolak");
        b.RequestFile("..\\rahasia.txt");
        b.RequestFile(Path.Combine(dir, "rahasia.txt"));
        b.RequestFile("sub\\berkas 7.txt");
        var taken = Path.Combine(dir, "b", "berkas 7.txt");
        for (int i = 0; i < 50 && !File.Exists(taken); i++) Thread.Sleep(100);
        Check(File.Exists(taken) && File.ReadAllText(taken) == "isi 7", "ambil file dari komputer lain");
        Check(!File.Exists(Path.Combine(dir, "b", "rahasia.txt")), "file di luar folder tidak bisa diambil");

        Thread.Sleep(10000);
        Check(ta.IsAlive && tb.IsAlive, "tetap tersambung saat diam 10 detik");
        b.Dispose();
        Check(ta.Join(5000) && tb.Join(5000), "putus terdeteksi");
        Directory.Delete(dir, true);
    }
}
