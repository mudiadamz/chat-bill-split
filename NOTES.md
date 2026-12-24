# NOTES

## The five checks

1. **One plain sentence**: "Tempel catatan patungan, langsung ketahuan siapa transfer ke siapa."
2. **A link that works on a phone in ten seconds**: a static page. "Coba contoh" shows the transfers on the first screen at 360 px. No sign-up, nothing to install.
3. **Ends in something people send**: a message for the WhatsApp group, and the same as a picture.
4. **Many people meet it weekly**: the proof is thin. It rests on one real post, read on 24 Dec 2026, of someone asking how to politely ask a colleague for lunch money they had paid for them. Searching Threads for "split bill" and "patungan" gave mostly other things. Articles describe the strain (https://www.dbs.com/spark/index/id_id/site/hacks/ingin-liburan-lancar-dan-persahabatan-langgeng-lakukan-6-strategi-patungan-biaya-ini.html).
5. **One thing with a twist**: one box and no form. The note is typed or pasted the way it stands in the chat.

What exists already, read on 24 Dec 2026: https://github.com/Weinssy/split-bill-kelompok has form fields, a payer picker, checkboxes and minimised transfers; https://github.com/grangerssketch/dipatung scans one receipt and is for one bill. These two do not describe reading a chat. Others may; nothing is claimed about them.

## Status

v0.2.0, 2026-12-24. Live at https://siapa-bayar-siapa.vercel.app since that day. Checked there in headless Chrome at 360 and 320 px: the example, one transfer ticked, an own note with a payment in it, the text and the picture. No console error, no sideways scroll, no request to another host.

New in v0.2.0: money already sent between friends is counted, from the note and from a tap.

Tested with `node --test` (267 tests) and headless Chrome at 360 and 320 px on a local server: everything from v0.1.0, and ticking one, undo, ticking all, reload, clear and its undo, a person who leaves the note, an emptied box, "udah tf" in the note, a missing receiver, too much sent, rounding, 14 long names, the text and the picture. No sideways scroll, no console error, no request to another host. 5,067 notes with ordinary expenses (67 typed by hand, 5,000 made up) were read by v0.1.0 and v0.2.0: one differed, "Andi bayar Budi 50rb", on purpose. About 90 notes with transfers were typed by hand.

The example is never kept after a reload, so neither are ticks on it. Ticks on an own note are.

`docs/demo.gif` was filmed again on the local server, because the transfer rows have a button now. It was not filmed on the live address. The steps are in `docs/demo-steps.json`.

## Done

- Reads names with a colon, "beli", "bayar", "dibayar", copied WhatsApp messages (sender pays unless the text names another), headings with lines under them, bare names, "Yang ikut: ...", "belum bayar", "tanpa Rina", "Rina ga ikut minuman", "buat Andi sama Budi".
- Whatever is not certain is asked, three questions at a time. What was not read is shown; when it could change the result, the page, the text and the picture say that it is not complete.
- Total, share, transfers, "dapat balik", "kurang", "Sudah pas". Every expense has its payer and sharers as chips.
- "Dodi udah transfer Andi 50rb" and its many forms, also in copied messages and in lists under "Yang udah transfer:". Never an expense: total and shares stay. "mau", "nanti", "belum" and "tolong transfer" are not payments. Without "udah" it is asked, and so are a missing person and an unclear direction. Without an amount it is shown.
- "Sudah ditransfer" on every transfer, with "Batalkan". Too much sent is owed back. A payment of somebody who left the note is listed as not counted.
- Once something was sent, the text and the picture start with what is left, then "Sudah ditransfer".
- Exact to the rupiah. "Bulatkan ke 500" rounds each transfer and says who gets more or less by it.
- Text for the group and a picture, 1080 px wide. The line with the address can be left out of the text.
- Kept on the phone, "Kosongkan" with an undo, works when storage is blocked.

## Left

- Not tried on a real phone: the share sheet, the keyboard and saving a picture inside other apps' browsers. Nobody outside has tried it yet.
- Debts ("Dodi utang Andi 50rb") and discounts are shown, not counted.
- "Budi sama Dodi udah tf Andi 100rb" is shown, not counted: each, or together? "Budi: udh ya ndi 100rb", without a word for sending, is still read as an expense.
- "Budi udah bayar makan ke Andi 100rb" is shown, not counted: a purchase or a repayment.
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

## How it is put together

- `src/chat-receipt/` holds `amounts`, `number-words`, `wrap-text` and `dom`, copied unchanged from `daily-stock-recap/src/chat-receipt`, which has them from the chat-receipt project (commit `edfec9f`). Nothing in them is edited here.
- `money.js` finds the amounts, `names.js` the names, `read-notes.js` reads the note, `settle.js` counts, `summary.js` makes the text. None of them knows the page.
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

- v0.2.0: the page broke as soon as everything was sent, because a value was used before it was set. All 267 tests were green; the check in Chrome found it. The tests do not run `app.js`.
- v0.2.0, but older: the first tap after typing a new note was lost, because leaving the box drew the page again under the finger. Leaving the box no longer draws the result.
- v0.2.0: "Budi tf parkir 35rb tanpa Dodi" had become a payment to Dodi. Comparing with v0.1.0 found it.
- "Belum bayar:" above a list with amounts was counted as if everybody had paid, and "Dodi 100rb (belum)" too. Both were already so in v0.1.0.

- "Hari" was in the list of first names, so "Hari 1: Andi makan 200rb" made a person called Hari who paid for everything. Pasting notes by hand found it.
- "Pengeluaran:" above a list became a person too, who paid all of it. An unknown word with a colon and nothing behind it is asked about now.
- "Kak Andi" after "Pak Andi" was merged without a question: "kak" was also in the list of words to skip. A test written before the code caught it.
- The names that share an expense had lost their colours, and looked like plain text instead of buttons. All tests were green; a screenshot showed it.
- A note without any name yet threw an error on every key press. The page looked fine, only the console check saw it.
