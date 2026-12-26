// Koneksi terenkripsi antar dua komputer + pengiriman file. Tidak bergantung pada Windows.
using System;
using System.Collections.Generic;
using System.IO;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

namespace JembatanPC
{
    public static class Msg
    {
        public const byte Hello = 1, Ping = 2, Enter = 3, Leave = 4, Move = 5, Button = 6, Key = 7,
            Release = 8, FileBegin = 9, FileChunk = 10, FileEnd = 11, FileAbort = 12,
            ListRequest = 13, ListReply = 14, GetRequest = 15, Clipboard = 16;

        public static byte[] Make(byte type, params object[] values)
        {
            var ms = new MemoryStream();
            var w = new BinaryWriter(ms);
            w.Write(type);
            foreach (var v in values)
            {
                if (v is int) w.Write((int)v);
                else if (v is long) w.Write((long)v);
                else if (v is double) w.Write((double)v);
                else if (v is bool) w.Write((bool)v);
                else if (v is string) w.Write((string)v);
                else throw new ArgumentException("tipe tidak dikenal");
            }
            w.Flush();
            return ms.ToArray();
        }
    }

    public sealed class Entry
    {
        public string Name;
        public bool IsFolder;
        public long Size;
    }

    public sealed class Link : IDisposable
    {
        const int Chunk = 32 * 1024, MaxFrame = 64 * 1024;
        readonly TcpClient tcp;
        readonly NetworkStream net;
        byte[] sendEnc, sendMac, recvEnc, recvMac;
        long sendSeq, recvSeq;
        readonly RandomNumberGenerator rng = RandomNumberGenerator.Create();

        readonly Queue<byte[]> control = new Queue<byte[]>();
        readonly Queue<string> files = new Queue<string>();
        readonly AutoResetEvent wake = new AutoResetEvent(false);
        volatile bool closed;

        FileStream incoming;
        string incomingPart, incomingFinal;
        long incomingSize;

        public string DownloadDir;
        public volatile string ShareDir;   // folder yang boleh dilihat komputer lain
        public Action<string, List<Entry>> OnList = delegate { };
        readonly List<Entry> listing = new List<Entry>();
        public Action<byte, BinaryReader> OnMessage = delegate { };
        public Action<string> OnStatus = delegate { };

        // listener: true pada komputer yang menunggu sambungan.
        public Link(TcpClient client, string password, bool listener, string downloadDir)
        {
            tcp = client;
            tcp.NoDelay = true;
            net = tcp.GetStream();
            net.ReadTimeout = 8000;
            net.WriteTimeout = 8000;
            DownloadDir = downloadDir;
            Handshake(password, listener);
        }

        void Handshake(string password, bool listener)
        {
            var mine = new byte[20];
            var nonce = new byte[16];
            rng.GetBytes(nonce);
            Encoding.ASCII.GetBytes("JPC1").CopyTo(mine, 0);
            nonce.CopyTo(mine, 4);
            net.Write(mine, 0, mine.Length);
            var theirs = ReadExact(20);
            if (Encoding.ASCII.GetString(theirs, 0, 4) != "JPC1") throw new IOException("Bukan aplikasi JembatanPC");

            var salt = new byte[32];
            Array.Copy(listener ? mine : theirs, 4, salt, 0, 16);
            Array.Copy(listener ? theirs : mine, 4, salt, 16, 16);
            byte[] k;
            using (var kdf = new Rfc2898DeriveBytes(password, salt, 100000)) k = kdf.GetBytes(128);
            var a = new[] { Slice(k, 0), Slice(k, 32) };
            var b = new[] { Slice(k, 64), Slice(k, 96) };
            sendEnc = (listener ? a : b)[0]; sendMac = (listener ? a : b)[1];
            recvEnc = (listener ? b : a)[0]; recvMac = (listener ? b : a)[1];

            WriteFrame(Msg.Make(Msg.Hello));
            var hello = ReadFrame();
            if (hello.Length != 1 || hello[0] != Msg.Hello) throw new IOException("Jabat tangan gagal");
        }

        static byte[] Slice(byte[] src, int at)
        {
            var r = new byte[32];
            Array.Copy(src, at, r, 0, 32);
            return r;
        }

        byte[] Mac(byte[] key, long seq, byte[] data, int count)
        {
            using (var h = new HMACSHA256(key))
            {
                var s = BitConverter.GetBytes(seq);
                h.TransformBlock(s, 0, s.Length, null, 0);
                h.TransformFinalBlock(data, 0, count);
                return h.Hash;
            }
        }

        void WriteFrame(byte[] plain)
        {
            byte[] iv = new byte[16];
            rng.GetBytes(iv);
            byte[] ct;
            using (var aes = Aes.Create())
            using (var enc = aes.CreateEncryptor(sendEnc, iv))
                ct = enc.TransformFinalBlock(plain, 0, plain.Length);
            int body = 16 + ct.Length;
            var frame = new byte[4 + body + 32];
            BitConverter.GetBytes(body + 32).CopyTo(frame, 0);
            iv.CopyTo(frame, 4);
            ct.CopyTo(frame, 20);
            var signed = new byte[body];
            Array.Copy(frame, 4, signed, 0, body);
            Mac(sendMac, sendSeq++, signed, body).CopyTo(frame, 4 + body);
            net.Write(frame, 0, frame.Length);
        }

        byte[] ReadExact(int n)
        {
            var buf = new byte[n];
            int got = 0;
            while (got < n)
            {
                int r = net.Read(buf, got, n - got);
                if (r <= 0) throw new IOException("Sambungan ditutup");
                got += r;
            }
            return buf;
        }

        byte[] ReadFrame()
        {
            int len = BitConverter.ToInt32(ReadExact(4), 0);
            if (len < 64 || len > MaxFrame) throw new IOException("Data rusak");
            var data = ReadExact(len);
            int body = len - 32;
            var expect = Mac(recvMac, recvSeq++, data, body);
            int diff = 0;
            for (int i = 0; i < 32; i++) diff |= expect[i] ^ data[body + i];
            if (diff != 0) throw new IOException("Kode sambungan salah");
            var iv = new byte[16];
            Array.Copy(data, iv, 16);
            using (var aes = Aes.Create())
            using (var dec = aes.CreateDecryptor(recvEnc, iv))
                return dec.TransformFinalBlock(data, 16, body - 16);
        }

        public void Send(byte[] message)
        {
            lock (control) control.Enqueue(message);
            wake.Set();
        }

        public void SendFile(string path)
        {
            lock (control) files.Enqueue(path);
            wake.Set();
        }

        // Blok sampai sambungan putus.
        public void Run()
        {
            var writer = new Thread(WriteLoop) { IsBackground = true };
            writer.Start();
            try
            {
                while (!closed) Handle(ReadFrame());
            }
            finally
            {
                Dispose();
                AbortIncoming();
                writer.Join(2000);
            }
        }

        // Pesan input selalu didahulukan daripada potongan file, supaya mouse tetap lancar.
        void WriteLoop()
        {
            FileStream outgoing = null;
            string name = null;
            long left = 0;
            var buf = new byte[Chunk + 1];
            var lastPing = DateTime.UtcNow;
            try
            {
                while (!closed)
                {
                    byte[] msg = null;
                    string next = null;
                    lock (control)
                    {
                        if (control.Count > 0) msg = control.Dequeue();
                        else if (outgoing == null && files.Count > 0) next = files.Dequeue();
                    }
                    if ((DateTime.UtcNow - lastPing).TotalSeconds >= 2)
                    {
                        WriteFrame(Msg.Make(Msg.Ping));
                        lastPing = DateTime.UtcNow;
                    }
                    if (msg != null) { WriteFrame(msg); continue; }
                    if (next != null)
                    {
                        try
                        {
                            outgoing = File.OpenRead(next);
                            name = Path.GetFileName(next);
                            left = outgoing.Length;
                        }
                        catch (Exception e) { outgoing = null; OnStatus("Gagal membuka file: " + e.Message); continue; }
                        WriteFrame(Msg.Make(Msg.FileBegin, name, left));
                        OnStatus("Mengirim " + name + " ...");
                        continue;
                    }
                    if (outgoing != null)
                    {
                        int n = 0;
                        try { if (left > 0) n = outgoing.Read(buf, 1, (int)Math.Min(Chunk, left)); }
                        catch (IOException) { n = 0; }
                        if (n > 0)
                        {
                            buf[0] = Msg.FileChunk;
                            var part = new byte[n + 1];
                            Array.Copy(buf, part, n + 1);
                            WriteFrame(part);
                            left -= n;
                        }
                        else
                        {
                            WriteFrame(Msg.Make(left == 0 ? Msg.FileEnd : Msg.FileAbort));
                            OnStatus((left == 0 ? "Terkirim: " : "Gagal mengirim: ") + name);
                            outgoing.Dispose();
                            outgoing = null;
                        }
                        continue;
                    }
                    wake.WaitOne(500);
                }
            }
            catch (Exception) { Dispose(); }
            finally { if (outgoing != null) outgoing.Dispose(); }
        }

        void Handle(byte[] data)
        {
            var r = new BinaryReader(new MemoryStream(data));
            byte type = r.ReadByte();
            try
            {
                switch (type)
                {
                    case Msg.Ping:
                    case Msg.Hello:
                        break;
                    case Msg.FileBegin:
                        AbortIncoming();
                        BeginIncoming(r.ReadString(), r.ReadInt64());
                        break;
                    case Msg.FileChunk:
                        if (incoming == null) break;
                        if (incoming.Length + data.Length - 1 > incomingSize) { AbortIncoming(); break; }
                        incoming.Write(data, 1, data.Length - 1);
                        break;
                    case Msg.FileEnd:
                        if (incoming == null) break;
                        if (incoming.Length != incomingSize) { AbortIncoming(); break; }
                        incoming.Dispose();
                        incoming = null;
                        File.Move(incomingPart, incomingFinal);
                        OnStatus("Diterima: " + incomingFinal);
                        break;
                    case Msg.FileAbort:
                        AbortIncoming();
                        break;
                    case Msg.ListRequest:
                        ReplyList(r.ReadString());
                        break;
                    case Msg.ListReply:
                        ReadList(r);
                        break;
                    case Msg.GetRequest:
                        var wanted = Resolve(r.ReadString());
                        if (wanted != null && File.Exists(wanted)) SendFile(wanted);
                        break;
                    default:
                        OnMessage(type, r);
                        break;
                }
            }
            catch (UnauthorizedAccessException e) { AbortIncoming(); OnStatus("Gagal menyimpan: " + e.Message); }
            catch (DirectoryNotFoundException e) { AbortIncoming(); OnStatus("Gagal menyimpan: " + e.Message); }
        }

        public const int MaxClipboard = 60000;

        public void RequestList(string relative) { Send(Msg.Make(Msg.ListRequest, relative)); }
        public void RequestFile(string relative) { Send(Msg.Make(Msg.GetRequest, relative)); }

        // Jalur dari komputer lain tidak boleh keluar dari folder yang dibagikan.
        public string Resolve(string relative)
        {
            var share = ShareDir;
            if (string.IsNullOrEmpty(share)) return null;
            try
            {
                var sep = Path.DirectorySeparatorChar;
                var root = Path.GetFullPath(share).TrimEnd(sep);
                var rel = relative.Replace('\\', sep).Replace('/', sep);
                if (Path.IsPathRooted(rel)) return null;
                var full = Path.GetFullPath(root + sep + rel).TrimEnd(sep);
                return full == root || full.StartsWith(root + sep, StringComparison.Ordinal) ? full : null;
            }
            catch (ArgumentException) { return null; }
            catch (NotSupportedException) { return null; }
            catch (PathTooLongException) { return null; }
        }

        void ReplyList(string relative)
        {
            var entries = new List<Entry>();
            var dir = Resolve(relative);
            try
            {
                if (dir != null)
                    foreach (var info in new DirectoryInfo(dir).GetFileSystemInfos())
                    {
                        if ((info.Attributes & (FileAttributes.Hidden | FileAttributes.System)) != 0) continue;
                        var file = info as FileInfo;
                        entries.Add(new Entry { Name = info.Name, IsFolder = file == null, Size = file == null ? 0 : file.Length });
                        if (entries.Count == 5000) break;
                    }
            }
            catch (IOException) { OnStatus("Folder tidak bisa dibaca"); }
            catch (UnauthorizedAccessException) { OnStatus("Folder tidak bisa dibaca"); }

            // Dipecah supaya muat dalam satu bingkai.
            int at = 0;
            do
            {
                var ms = new MemoryStream();
                var w = new BinaryWriter(ms);
                int n = Math.Min(50, entries.Count - at);
                w.Write(Msg.ListReply);
                w.Write(relative);
                w.Write(at == 0);
                w.Write(at + n >= entries.Count);
                w.Write(n);
                for (int i = at; i < at + n; i++)
                {
                    w.Write(entries[i].Name);
                    w.Write(entries[i].IsFolder);
                    w.Write(entries[i].Size);
                }
                w.Flush();
                Send(ms.ToArray());
                at += n;
            } while (at < entries.Count);
        }

        void ReadList(BinaryReader r)
        {
            var relative = r.ReadString();
            if (r.ReadBoolean()) listing.Clear();
            bool last = r.ReadBoolean();
            for (int n = r.ReadInt32(); n > 0; n--)
                listing.Add(new Entry { Name = r.ReadString(), IsFolder = r.ReadBoolean(), Size = r.ReadInt64() });
            if (last) OnList(relative, new List<Entry>(listing));
        }

        public static string SafeName(string name)
        {
            // Buang folder apa pun, baik pemisah Windows maupun Unix.
            name = name.Substring(Math.Max(name.LastIndexOf('/'), name.LastIndexOf('\\')) + 1);
            foreach (var c in "<>:\"|?*") name = name.Replace(c, '_');
            foreach (var c in Path.GetInvalidFileNameChars()) name = name.Replace(c, '_');
            name = name.TrimEnd('.', ' ');
            return name.Length == 0 ? "file" : name;
        }

        void BeginIncoming(string name, long size)
        {
            Directory.CreateDirectory(DownloadDir);
            name = SafeName(name);
            string target = Path.Combine(DownloadDir, name);
            for (int i = 2; File.Exists(target) || File.Exists(target + ".part"); i++)
                target = Path.Combine(DownloadDir,
                    Path.GetFileNameWithoutExtension(name) + " (" + i + ")" + Path.GetExtension(name));
            incomingFinal = target;
            incomingPart = target + ".part";
            incomingSize = size;
            incoming = new FileStream(incomingPart, FileMode.CreateNew);
            OnStatus("Menerima " + name + " ...");
        }

        void AbortIncoming()
        {
            var f = Interlocked.Exchange(ref incoming, null);
            if (f == null) return;
            f.Dispose();
            try { File.Delete(incomingPart); } catch (IOException) { }
            OnStatus("File tidak lengkap, dibatalkan");
        }

        public void Dispose()
        {
            closed = true;
            wake.Set();
            tcp.Close();
        }
    }
}
