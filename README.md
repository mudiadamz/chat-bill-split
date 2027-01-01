# Siapa Bayar Siapa

**Tempel catatan patungan, langsung ketahuan siapa transfer ke siapa.**

<p align="center">
  <a href="https://siapa-bayar-siapa.admuiux.com"><img src="docs/demo.gif" width="340" alt="Video: catatan patungan diketik seperti di chat, muncul Dodi transfer Rp 80.000 ke Andi dan Rina transfer Rp 60.000 ke Sari, lalu pesannya siap dikirim ke grup"></a>
</p>

<h3 align="center"><a href="https://siapa-bayar-siapa.admuiux.com">Coba sekarang, gratis</a></h3>
<p align="center">Langsung jalan di HP. Tanpa daftar, tanpa pasang aplikasi.</p>

<p align="center">Dipimpin <a href="https://mudiadamz.github.io/speaking/">Adam Mudianto</a>, developer lead.</p>

## Pernah begini?

Habis bakar-bakar tahun baru. Andi beli ayam, Budi beli minuman, Sari bayar jagung. Besoknya harus ada yang menghitung siapa kurang berapa, lalu menagih. Hitungnya malas, nagihnya nggak enak.

Di sini catatannya cukup ditempel. Hasilnya beberapa transfer saja, dan pesan yang sopan buat grup.

## Yang kamu dapat

- **Tahu siapa transfer ke siapa.** Langsung jadi beberapa transfer, bukan semua orang ke semua orang.
- **Nagihnya nggak canggung.** Pesan buat grup sudah jadi, lengkap dengan siapa bayar apa. Bisa teks, bisa gambar.
- **Ketahuan siapa yang sudah transfer.** Ketuk **Sudah ditransfer**, sisanya dihitung lagi. Pesannya bisa dikirim ulang ke grup sebagai kabar terbaru.
- **Yang nggak ikut, nggak ikut bayar.** Rina nggak minum? Tulis `tanpa Rina`, atau ketuk namanya.
- **Pas sampai rupiah terakhir.** Mau angka yang enak ditransfer? Ketuk **Bulatkan ke 500**.
- **Catatanmu tetap di HP kamu.** Tidak dikirim ke mana pun.

## Cara pakainya

| 1. Tempel catatannya | 2. Kirim ke grup |
|---|---|
| <img src="docs/phone.png" width="300" alt="Catatan patungan diketik biasa, di bawahnya: Dodi ke Andi Rp 80.000, Rina ke Sari Rp 60.000"> | <img src="docs/picture.png" width="300" alt="Gambar buat grup: total Rp 380.000, siapa transfer ke siapa, siapa bayar apa, dan bagian masing-masing"> |

## Yang bisa ditulis

| Kamu tulis | Artinya |
|---|---|
| `Andi: ayam 180rb, arang 35rb` | Andi yang bayar dua-duanya |
| `Sari bayar villa 1,2jt` | Sari yang bayar |
| `arang 35rb dibayar Budi` | Budi yang bayar |
| `minuman 90rb tanpa Rina` | Rina tidak ikut membagi |
| `kopi 40rb buat Andi sama Budi` | cuma dibagi berdua |
| `Yang ikut: Andi, Budi, Dodi` | semua yang ikut patungan |
| `Dodi udah transfer Andi 50rb` | utang Dodi berkurang, total belanja tetap |

Pesan yang disalin dari WhatsApp juga bisa. Yang mengirim pesan dianggap yang bayar, kecuali pesannya menyebut orang lain.

## Yang sering ditanya

**Kalau salah baca?** Yang meragukan ditanyakan, tidak ditebak. Yang tidak kebaca ditunjukkan, dan bisa kamu abaikan kalau memang bukan belanja. Tetap cek sebelum dikirim, ya.

**Rina dan Rini?** Dianggap dua orang, lalu kamu ditanya. Kalau ada yang menulis `Rin` saja, kamu ditanya itu Rina, Rini, atau orang lain. `Kak Andi` dan `andi` langsung dianggap satu orang.

**Ada dua Budi?** Tulis bedanya, misalnya `Budi A` dan `Budi B`, `Budi RT1` dan `Budi RT2`, atau `Budi (kantor)` dan `Budi (rumah)`. Kalau `Budi Santoso 100rb` dan `Budi Hartono 50rb`, kamu ditanya dulu itu dua orang atau barang yang dibeli Budi.

**Ada yang sudah transfer duluan?** Ketuk **Sudah ditransfer** di barisnya, atau tulis `Dodi udah transfer Andi 50rb`. Kalau kelebihan, kelihatan siapa yang harus mengembalikan. Kalau penerimanya tidak ditulis, kamu ditanya.

**Transfernya dicek ke bank?** Tidak. Halaman ini percaya saja sama yang kamu ketuk atau tulis, jadi cek sendiri uangnya sudah masuk atau belum.

**Satu barang dibayar berdua?** Tulis masing-masing bayar berapa, misalnya `Andi 600rb, Budi 600rb`.

**Ini jumlah transfer paling sedikit?** Biasanya sedikit, tapi tidak dijamin yang paling sedikit.

**Kalau dibulatkan, selisihnya ke mana?** Dianggap beres di antara mereka berdua, jadi tidak muncul transfer kecil beberapa ratus rupiah.

**Nomor rekening?** Belum ada di versi ini.

**Ganti HP, catatannya ikut?** Tidak, karena hanya tersimpan di HP itu.

---

## Buat developer

- Halaman statis: HTML, CSS, dan JavaScript biasa (ES modules). Tanpa build step, tanpa dependency.
- Tidak ada request ke host lain. `Content-Security-Policy` di `index.html` juga memblokir pengiriman data (`connect-src 'none'`). Catatannya disimpan di `localStorage`.
- `src/read-notes.js` membaca catatan, `src/settle.js` menghitung transfernya (greedy). Uang yang sudah ditransfer dibaca di `src/read-payment.js` dan `src/payments.js`. Semuanya pure function tanpa DOM:

  ```js
  import { readNotes } from "./src/read-notes.js";
  import { settle } from "./src/settle.js";

  const { people, expenses, payments, questions } = readNotes("Andi: ayam 180rb\nBudi\nBudi udah transfer Andi 50rb");
  const isCounted = (entry) => entry.isCounted;
  settle(people.map(({ key }) => key), expenses.filter(isCounted), { payments: payments.filter(isCounted) }).transfers;
  // [{ from: "budi", to: "andi", exact: 40000, amount: 40000 }]
  ```

- Pembaca harganya dari project [chat-receipt](https://github.com/mudiadamz/chat-receipt), disalin tanpa diubah ke `src/chat-receipt/`.

```sh
git clone https://github.com/mudiadamz/chat-bill-split.git
cd chat-bill-split
python -m http.server 8000   # lalu buka http://localhost:8000
node --test "tests/*.test.js" # Node 22
```

Catatan pengerjaan, keputusan tersulit, dan kesalahannya ada di [NOTES.md](NOTES.md).

## English summary

A static page for friends in Indonesia who shared costs. Paste who paid for what, the way it is written in the chat, and get the few transfers that settle it, plus a message and a picture for the group. Anything that can mean two things is asked, never guessed. Vanilla JavaScript, no dependencies, no build step, no requests to other hosts. MIT licence.

## Pembuatnya

Dibuat oleh [Adam Mudianto](https://mudiadamz.github.io/speaking/), developer lead. Membuat software sejak 2015. Ada yang mau ditanyakan? Sapa saja di [Threads @adm.uiux](https://www.threads.com/@adm.uiux).
