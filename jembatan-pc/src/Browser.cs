// Jendela untuk melihat dan mengambil file dari komputer lain.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace JembatanPC
{
    sealed class Browser : Form
    {
        readonly Link link;
        readonly ListView view = new ListView();
        readonly Label where = new Label();
        string current = "";

        public Browser(Link link)
        {
            this.link = link;
            Text = "File komputer lain";
            Font = new Font("Segoe UI", 9f);
            AutoScaleDimensions = new SizeF(96, 96);
            AutoScaleMode = AutoScaleMode.Dpi;
            ClientSize = new Size(560, 420);

            var up = new Button { Text = "Naik" };
            var refresh = new Button { Text = "Muat ulang" };
            var get = new Button { Text = "Ambil file" };
            up.SetBounds(10, 10, 70, 28);
            refresh.SetBounds(86, 10, 90, 28);
            get.SetBounds(182, 10, 110, 28);
            where.SetBounds(300, 16, 250, 20);
            where.AutoEllipsis = true;
            view.SetBounds(10, 46, 540, 364);
            view.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;
            view.View = View.Details;
            view.FullRowSelect = true;
            view.Columns.Add("Nama", 390);
            view.Columns.Add("Ukuran", 120, HorizontalAlignment.Right);
            Controls.AddRange(new Control[] { up, refresh, get, where, view });

            up.Click += delegate
            {
                int cut = current.LastIndexOf('\\');
                Go(cut < 0 ? "" : current.Substring(0, cut));
            };
            refresh.Click += delegate { Go(current); };
            get.Click += delegate { Take(); };
            view.ItemActivate += delegate
            {
                if (view.SelectedItems.Count == 0) return;
                var e = (Entry)view.SelectedItems[0].Tag;
                if (e.IsFolder) Go(Join(e.Name));
                else Take();
            };
            Shown += delegate { Go(""); };
        }

        string Join(string name) { return current.Length == 0 ? name : current + "\\" + name; }

        void Go(string path)
        {
            current = path;
            view.Items.Clear();
            where.Text = "Memuat...";
            link.RequestList(path);
        }

        void Take()
        {
            foreach (ListViewItem item in view.SelectedItems)
            {
                var e = (Entry)item.Tag;
                if (!e.IsFolder) link.RequestFile(Join(e.Name));
            }
        }

        public void ShowList(string path, List<Entry> entries)
        {
            if (path != current) return;
            entries.Sort(delegate(Entry a, Entry b)
            {
                if (a.IsFolder != b.IsFolder) return a.IsFolder ? -1 : 1;
                return string.Compare(a.Name, b.Name, StringComparison.CurrentCultureIgnoreCase);
            });
            view.BeginUpdate();
            view.Items.Clear();
            foreach (var e in entries)
            {
                var item = new ListViewItem(new[] { e.IsFolder ? "[" + e.Name + "]" : e.Name,
                    e.IsFolder ? "" : Math.Max(1, (e.Size + 1023) / 1024).ToString("N0") + " KB" });
                item.Tag = e;
                view.Items.Add(item);
            }
            view.EndUpdate();
            where.Text = (current.Length == 0 ? "(folder utama)" : current) + (entries.Count == 0 ? " - kosong" : "");
        }
    }
}
