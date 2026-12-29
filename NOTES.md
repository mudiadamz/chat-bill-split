# NOTES

## The five checks

1. **One plain sentence**: "Tempel catatan patungan, langsung ketahuan siapa transfer ke siapa."
2. **A link that works on a phone in ten seconds**: a static page. "Coba contoh" shows the transfers on the first screen at 360 px. No sign-up, nothing to install.
3. **Ends in something people send**: a message for the WhatsApp group, and the same as a picture.
4. **Many people meet it weekly**: the proof is thin. It rests on one real post, read on 24 Dec 2026, of someone asking how to politely ask a colleague for lunch money they had paid for them. Searching Threads for "split bill" and "patungan" gave mostly other things. Articles describe the strain (https://www.dbs.com/spark/index/id_id/site/hacks/ingin-liburan-lancar-dan-persahabatan-langgeng-lakukan-6-strategi-patungan-biaya-ini.html).
5. **One thing with a twist**: one box and no form. The note is typed or pasted the way it stands in the chat.

What exists already, read on 24 Dec 2026: https://github.com/Weinssy/split-bill-kelompok has form fields, a payer picker, checkboxes and minimised transfers; https://github.com/grangerssketch/dipatung scans one receipt and is for one bill. These two do not describe reading a chat. Others may; nothing is claimed about them.

## Status

v0.2.2, 2026-12-29. Two people with one first name are no longer merged without a question. Checked with `npm test` (382 tests) and node only. **How it looks on a phone was not checked for this version: no browser was used.** The new question goes through the same code as the others, but nobody has looked at it, at the longer names on the page or at the picture.

New in v0.2.2:

- "Budi A" and "Budi B", "Budi 1" and "Budi 2", "Budi RT1" and "Budi RT2", "Budi (kantor)" and "Budi (rumah)" are different people. They were one Budi who had bought "A" and "B", and everybody's share was wrong.
- "Budi Santoso 100rb" and "Budi Hartono 50rb": asked once for each first name, people or things. "Campur" asks one by one. Known things ("Budi ayam", "Budi arang") are not asked about.
- "Budi" beside "Budi S" or "Budi Santoso": asked whether they are the same.
- "Sari: 0", "Sari: 0rb" and "Sari: Rp0" mean that Sari is in and paid nothing.
- Names are kept up to 40 letters. In the picture a long name that shares its first name is cut in the middle, so its end stays readable.

Every note in the tests of v0.2.1 (1,618 readings) gave the same result and no new question. About 4,600 made-up notes with shared first names, answered the way somebody who knows would, gave no wrong result without a question.

v0.2.1, 2026-12-24. Live since that day, and at https://siapa-bayar-siapa.admuiux.com since 2026-12-25. Checked on the first address in headless Chrome at 360 and 320 px: both notes that went wrong, the questions, the result, the text, the picture and a reload. No console error, no sideways scroll, no request to another host.

New in v0.2.1: a shortened name is asked about, and "bakar2", dates and years no longer make a right result "belum lengkap". Both were met by somebody trying the page.

v0.2.1 was tested with `node --test` (345 tests) and headless Chrome at 360 and 320 px on a local server: both notes that went wrong, through the questions to the result, the text and the picture, each answer after a reload, "Abaikan", long names in the question buttons, and at 360 px everything about payments from v0.2.0. No sideways scroll, no console error, no request to another host.

Compared with v0.2.0: 9,000 made-up notes and 319 lines from the tests gave the same. Of 3,000 made-up notes with similar names, chatter and payments, 16 differed: all of them now ask whether Andi is Andika, Ani is Anita or Nur is Nurul, where the short name was only mentioned in passing. Of 167 typed by hand, two differed: a title with "bakar2", and "Budi: udh ya ndi 100rb", which is asked now.

The example is never kept after a reload, so neither are ticks on it. Ticks on an own note are.

`docs/demo.gif` and `docs/demo.mp4` were filmed again on 2026-12-25 at https://siapa-bayar-siapa.admuiux.com, because the first ones ended on the old address. The steps are in `docs/demo-steps.json`. `docs/picture.png` is what "Simpan gambar" saved there from the app's own example.

## Done

- Reads names with a colon, "beli", "bayar", "dibayar", copied WhatsApp messages (sender pays unless the text names another), headings with lines under them, bare names, "Yang ikut: ...", "belum bayar", "tanpa Rina", "Rina ga ikut minuman", "buat Andi sama Budi".
- Whatever is not certain is asked, three questions at a time. What was not read is shown; when it could change the result, the page, the text and the picture say that it is not complete.
- "Rin" with a Rina and a Rini in the note: "Rin itu Rina, Rini, atau orang lain?", one question with a button for each. Also "Ndi" for Andi, and in a payment, "Yang ikut: ..." and "buat Rin sama Dewi". Who sent money to Rina is not Rina, so she is no candidate then. Two senders in one copied chat are two people.
- Andi and Andika, two ordinary first names, are asked about only when Andi is just mentioned in passing (in a payment, "buat Andi", "tanpa Andi"). Ani and Rani are not asked about.
- "bakar2", "semua2nya", "31 Des", "31/12", "tgl 31" and "tahun baru 2027" are chat. A year without such a word is chat only beside an occasion ("Liburan Bali 2027") and when nobody is named. 2000 and 2050 are always asked about, as somebody may have paid that.
- "Abaikan" on a line that was not read, for that line with that reason.
- Total, share, transfers, "dapat balik", "kurang", "Sudah pas". Every expense has its payer and sharers as chips.
- "Dodi udah transfer Andi 50rb" and its many forms, also in copied messages and in lists under "Yang udah transfer:". Never an expense: total and shares stay. "mau", "nanti", "belum" and "tolong transfer" are not payments. Without "udah" it is asked, and so are a missing person and an unclear direction. Without an amount it is shown.
- "Sudah ditransfer" on every transfer, with "Batalkan". Too much sent is owed back. A payment of somebody who left the note is listed as not counted.
- Once something was sent, the text and the picture start with what is left, then "Sudah ditransfer".
- Exact to the rupiah. "Bulatkan ke 500" rounds each transfer and says who gets more or less by it.
- Text for the group and a picture, 1080 px wide. The line with the address can be left out of the text.
- Kept on the phone, "Kosongkan" with an undo, works when storage is blocked.
- Text typed before the script runs goes under the saved notes, and "Coba contoh" is only shown once it works (`tests/open-page.js` runs `app.js` for this).

## Left

Two people with one first name can still be merged without a question here:

- "Budi 100rb" and "Budi 2 ayam 50rb" is one Budi with two chickens, also when somebody is called "Budi 2". Two different numbers in front of things are asked about.
- The word behind the name is a known thing or a small word: "Budi kos" and "Budi listrik", "Budi Jago" and "Budi Mandiri" (also banks).
- Told apart only by an emoji or behind a comma: "Budi, kantor 100rb".
- "Yang ikut: Budi, Sari" with one "Budi Santoso 100rb" is read as the same Budi.

And the other way round: "Budi Bali: tiket 100rb" and "Budi Lombok: tiket 50rb", with capitals and a colon, are two people without a question. This was so before.

- First names that are not in the list ("Memet A 100rb", "Muhammad Iqbal 50rb") are asked about line by line, not once.
- A note kept from before v0.2.2 in which one Budi is now two: a transfer ticked for "Budi" is shown as not counted, and taps on "Budi" are gone. The page says that it is not complete because of the tick, not because of the taps.
- Not tried on a real phone: the share sheet, the keyboard and saving a picture inside other apps' browsers. Nobody outside has tried it yet.
- The page says that notes can disappear on an iPhone: Safari may delete what a site saved after seven days of Safari use without a visit to that site (https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/). Not tried on a real iPhone.
- Debts ("Dodi utang Andi 50rb") and discounts are shown, not counted.
- "Budi sama Dodi udah tf Andi 100rb" is shown, not counted: each, or together? "Budi: udh ya ndi 100rb", without a word for sending, is asked about as an expense.
- "Budi udah bayar makan ke Andi 100rb" is shown, not counted: a purchase or a repayment.
- "Lia" for Amelia, "Ita" for Anita: two ordinary names of which one ends in the other are taken as two people without a question.
- "Rin ga ikut ayam", when Rin is written nowhere else, is shown as not counted, not asked.
- "Mbul 15rb" below "Rina: pizza 210rb", with a nickname nobody else in the note resembles, is read as something Rina bought. This was so before.
- Times and house numbers ("jam 7 kumpul") are still shown as not counted. "Abaikan" takes them away.
- A tick is always for the whole amount of the row. A part has to be written in the note.
- In "Yang ikut: ...", an unlisted first and last name are read as two people ("Muhammad Rizky"). This was so before.
- The picture lists at most 12 sent transfers, then "dan 3 transfer lagi".
- Two payers for one amount ("Andi sama Budi bayar villa") is not counted; the page asks to write what each paid.
- The transfers come from a simple greedy settlement: few, but not proven to be the fewest.
- A tap on a chip belongs to its line. When that line is typed differently, the tap is gone and the text counts again.
- Common first names and things are in lists (`src/words.js`). A nickname that is not there may be asked about.
- No bank account numbers, on purpose.
- The browser check and the script for `docs/og.png` and the icons are not in the repository.

## Where the address is

`src/address.js` (the text and the picture), the tags in the head of `index.html`, `README.md` and `docs/demo-steps.json`. A test checks that they agree. After publishing, also the repository's homepage. The film shows only the page, but the text in its last step names the address.

The first address, https://siapa-bayar-siapa.vercel.app, stays online without a redirect: a note is kept in the browser under the address it was typed at, so whoever started there finds it only there. Both show the same Vercel project, and a push to `main` updates both.

## How it is put together

- `src/chat-receipt/` holds `amounts`, `number-words`, `wrap-text` and `dom`, copied unchanged from `daily-stock-recap/src/chat-receipt`, which has them from the chat-receipt project (commit `edfec9f`). Nothing in them is edited here.
- `money.js` finds the amounts, `names.js` the names, `read-notes.js` reads the note, `settle.js` counts, `summary.js` makes the text. None of them knows the page.
- `same-names.js` looks at the whole note before a line is read, and decides which words behind a first name are part of the name. While the lines are read, "Budi RT1" is one word of letters (`joinTag` in `names.js`), so no other rule can take "RT1" for an item or "1" for a price. `showTags` turns it back; nothing outside the reader ever sees it.
- What was said about "Santoso" is kept per word (`tag|budi santoso`: `person`, `thing` or `ask`), so a Budi Wijaya who comes later is asked about alone.
- `chat-line.js` has the shape of a copied message and of a list, for both readers.
- `plain-numbers.js` knows which numbers are no price: dates, years, "bakar2".
- Who "Rin" is, is kept per pair (`same|rini|rin`: yes, `same|rina|rin`: no), like the answer about Rina and Rini. So a Rinto who comes later is asked about alone.
- `read-payment.js` decides whether a piece of a line is money between friends, and in which direction. `payments.js` keeps those pieces, asks what is open and compares them with the ticks. `read-notes.js` asks it before it looks for an expense.
- A tick is `{ id, from, to, fromName, toName, amount, rounding, seen }` in `sent`, beside the note. v0.1.0 did not have `sent`; its notes still load.
- `settle.js` takes payments off one by one. One that fits a transfer only makes that row smaller, so what the others were told stays true. Only a payment that does not fit makes it settle again.
- The note is read up to three times: a nickname on line one is often only clear on line five.
- Answers and taps are kept beside the note, never written into it.

## Hardest decision

"bensin 300rb Budi": did Budi pay it, or was it for Budi? In a list of what was paid it is nearly always the payer, in a list of what everybody ordered it is not. Reading it as the payer would have been quicker, and now and then wrong without anybody noticing. It is asked, but once for the whole note instead of once per line.

In v0.2.0: Dodi is ticked as sent, and later his message "udah tf Andi 80rb" is pasted. Counting both would make Andi owe Dodi money, and dropping one could be wrong too. A tick remembers how many payments between those two the note held at that moment. One that appears later is asked about, and counts once until the answer. The same when both sides write about one transfer.

## Rounding and ticks

Who ticks a rounded transfer sent the rounded amount. The page shows that amount (33.500), settles the exact one (33.333), and keeps the difference (167) with the tick as a gift between those two. So no transfer of a few hundred rupiah appears afterwards, also not when rounding is switched off or the note changes. The line under "Bulatkan ke 500" still says who got more or less.

A payment in the note of exactly the rounded amount counts the same way while rounding is on. A rest below 500 after a payment is then not asked for. With rounding off, everything in the note is counted to the rupiah.

## The mistakes

- v0.2.1 and before: "Budi A 100rb", "Budi B 50rb", "Sari" gave two people, items "A" and "B", and a wrong transfer marked as complete. A first name from the list ended the name, and the rest became the item. The made-up groups in the tests only had different first names, so they never showed it; `tests/generated-same-names.test.js` does now, and found three more such cases while this was fixed.
- v0.2.0: "Rin: gelas 15rb" beside Rina and Rini became a sixth person without a question, because names under four letters were never compared. Every share was wrong and nothing said so.
- v0.2.0: the page broke as soon as everything was sent, because a value was used before it was set. All 267 tests were green; the check in Chrome found it. The tests do not run `app.js`.
- v0.2.0, but older: the first tap after typing a new note was lost, because leaving the box drew the page again under the finger. Leaving the box no longer draws the result.
- v0.2.0: "Budi tf parkir 35rb tanpa Dodi" had become a payment to Dodi. Comparing with v0.1.0 found it.
- "Belum bayar:" above a list with amounts was counted as if everybody had paid, and "Dodi 100rb (belum)" too. Both were already so in v0.1.0.

- "Hari" was in the list of first names, so "Hari 1: Andi makan 200rb" made a person called Hari who paid for everything. Pasting notes by hand found it.
- "Pengeluaran:" above a list became a person too, who paid all of it. An unknown word with a colon and nothing behind it is asked about now.
- "Kak Andi" after "Pak Andi" was merged without a question: "kak" was also in the list of words to skip. A test written before the code caught it.
- The names that share an expense had lost their colours, and looked like plain text instead of buttons. All tests were green; a screenshot showed it.
- A note without any name yet threw an error on every key press. The page looked fine, only the console check saw it.
