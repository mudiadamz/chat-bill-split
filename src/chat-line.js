// The shape of one line in a note: a copied message, or a list of who takes part.
const DATE = "\\d{1,2}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?";
const TIME = "\\d{1,2}[.:]\\d{2}(?:[.:]\\d{2})?(?:\\s?[AaPp]\\.?[Mm]\\.?)?";
export const STAMP = new RegExp(`^[\\u200e\\u200f\\s]*(?:\\[(?:${DATE},?\\s+${TIME}|${TIME},?\\s+${DATE})\\]\\s*|(?:${DATE},?\\s+${TIME})\\s+[-–]\\s+)`);
export const SENDER = /^~?\s*([^:]{1,40}):(?:\s+|$)([^]*)$/;
export const PHONE = /^\+?\d[\d\s()-]{6,}$/;
export const LIST = /^\s*(?:(?:dan|ini|nah)\s+)?(?:(?:yang|yg)\s+)?(?:ikut|ikutan|hadir|dateng|datang|peserta|anggota|orangnya|orang2nya|personil|member|nama|nama2|namanya|orang)(?:nya)?(?:\s+(?:patungan|makan|acara))?\s*(?::|(?=\s)|$)\s*([^]*)$/iu;

export const splitLines = (text) => text.replace(/\r/g, "").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\u00a0|\u202f/g, " ").split("\n");

/** Without the bullet, the number and the bold marks in front of what somebody wrote. */
export const withoutBullet = (line) => line.replace(/^[\s•·*>▪●✓✅-]+/u, "").replace(/^\d{1,2}[.)]\s+(?=\p{L})/u, "").replace(/\*(?=[\p{L}\p{N}])|\*$/gu, "")
  .replace(/^(?:hari|day|tgl|tanggal)(?:\s+ke)?[-\s]*\d+\s*:\s*/iu, "");
