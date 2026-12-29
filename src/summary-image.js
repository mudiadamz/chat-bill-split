// Draw the result on a canvas, 1080 px wide, clear to somebody who never saw the page.
import { wrapText } from "./chat-receipt/wrap-text.js";
import { formatRupiah } from "./rupiah.js";

const WIDTH = 360;
const SHARPNESS = 3;
const MAX_PIXELS = 16_000_000; // iPhones refuse larger canvases
const LEFT = 24;
const RIGHT = WIDTH - 24;
const MOST_SENT = 12; // more rows than this push the rest out of sight in a chat
const COLOR = { coral: "#ff7452", cream: "#fff5ec", ink: "#321538", soft: "#6d5470", line: "#ecd5c5", white: "#ffffff", sun: "#ffd166", mint: "#0a7a58", plum: "#a3195b" };
const DOTS = ["#ffb39e", "#8fe0c0", "#ffd977", "#b9c8ff", "#f6b0dc", "#bfe57f", "#9fdcf2", "#d9bff7"];
const FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const font = (weight, size) => `${weight} ${size}px ${FAMILY}`;

export function drawSummary(canvas, summary, address) {
  const context = canvas.getContext("2d");
  const { steps, height } = layOut(context, summary, address);
  const scale = Math.min(SHARPNESS, Math.sqrt(MAX_PIXELS / (WIDTH * height)));
  canvas.width = Math.round(WIDTH * scale);
  canvas.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.fillStyle = COLOR.cream;
  context.fillRect(0, 0, WIDTH, height);
  for (const step of steps) step();
}

// First decide where everything goes, then draw: the height is only known at the end.
function layOut(context, summary, address) {
  const steps = [];
  const measure = (style) => (text) => {
    context.font = style;
    return context.measureText(text).width;
  };
  const write = (text, x, y, style, color, align = "left") => steps.push(() => {
    context.font = style;
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(text, x, y);
  });
  const firstNames = summary.balances.map(({ name }) => name.split(" ")[0]);
  const shorten = (text, style, width) => {
    if (measure(style)(text) <= width) return text;
    const [first] = text.split(" ");
    if (firstNames.filter((name) => name === first).length > 1) return shortenMiddle(text, (short) => measure(style)(short) <= width);
    let short = [...text];
    while (short.length > 1 && measure(style)(`${short.join("")}…`) > width) short = short.slice(0, -1);
    return `${short.join("")}…`;
  };
  const colorOf = new Map(summary.balances.map(({ key }, index) => [key, DOTS[index % DOTS.length]]));
  const dot = (key, name, x, y, radius) => steps.push(() => {
    context.fillStyle = colorOf.get(key);
    circle(context, x, y, radius);
    context.fillStyle = COLOR.ink;
    context.font = font(800, radius);
    context.textAlign = "center";
    context.fillText([...name][0].toUpperCase(), x, y + radius * 0.36);
  });

  steps.push(() => drawHeader(context));
  write("Patungan kita", LEFT, 38, font(700, 15), COLOR.ink);
  write(formatRupiah(summary.total), LEFT, 78, font(800, 36), COLOR.ink);
  const each = summary.isEven ? `, ${formatRupiah(summary.balances[0].share)} per orang` : "";
  write(`dibagi ${summary.count} orang${each}`, LEFT, 101, font(600, 14), COLOR.ink);
  let y = 158;

  const title = (text) => {
    write(text, LEFT, y, font(800, 17), COLOR.ink);
    y += 12;
  };

  const isDone = summary.isAllSent && summary.isComplete;
  title(summary.transfers.length > 0 ? "Tinggal transfer" : isDone ? "Semua sudah lunas" : summary.isAllSent ? "Belum ada lagi yang perlu ditransfer" : "Semua sudah pas");
  if (summary.transfers.length === 0 && (isDone || !summary.isAllSent)) {
    write(isDone ? "Makasih ya, semuanya!" : "Tidak ada yang perlu transfer.", LEFT, y + 14, font(500, 14), COLOR.soft);
    y += 24;
  }
  for (const { from, fromKey, to, toKey, amount } of summary.transfers) {
    const top = y;
    const money = formatRupiah(amount);
    const nameStyle = font(700, 15);
    const wide = RIGHT - LEFT - 32 - 26 * 2 - 48; // for both names
    const beside = wide - measure(font(800, 18))(money) - 10;
    // Who gets the money has to be readable: long names get the whole line, the amount goes under them.
    const isTall = measure(nameStyle)(from) + measure(nameStyle)(to) > beside;
    const height = isTall ? 84 : 56;
    const [fromName, toName] = shortenPair(from, to, (isTall ? wide : beside) / 2, (name, width) => shorten(name, nameStyle, width), measure(nameStyle));
    steps.push(() => drawTicket(context, LEFT, top, RIGHT - LEFT, height));
    let x = LEFT + 28;
    dot(fromKey, from, x, top + 28, 13);
    write(fromName, x + 19, top + 33, nameStyle, COLOR.ink);
    x += 19 + measure(nameStyle)(fromName) + 8;
    const arrowAt = x;
    steps.push(() => drawArrow(context, arrowAt, top + 28));
    x += 18 + 8 + 13;
    dot(toKey, to, x, top + 28, 13);
    write(toName, x + 19, top + 33, nameStyle, COLOR.ink);
    write(money, RIGHT - 16, top + (isTall ? 67 : 34), font(800, 18), COLOR.ink, "right");
    y += height + 8;
  }
  if (summary.isRounded && summary.transfers.length > 0) {
    write("Dibulatkan ke Rp 500 terdekat.", LEFT, y + 10, font(500, 13), COLOR.soft);
    y += 16;
  }

  if (summary.sent.length > 0) {
    y += 26;
    title("Sudah ditransfer");
    y += 12;
    for (const { from, to, amount } of summary.sent.slice(0, MOST_SENT)) {
      const [money, style] = [formatRupiah(amount), font(600, 14)];
      const nameWidth = (RIGHT - LEFT - 26 - measure(font(700, 14))(money) - 12 - measure(style)(" → ")) / 2;
      const at = y;
      steps.push(() => drawCheck(context, LEFT + 9, at - 5));
      write(shortenPair(from, to, nameWidth, (name, width) => shorten(name, style, width), measure(style)).join(" → "), LEFT + 26, y, style, COLOR.ink);
      write(money, RIGHT, y, font(700, 14), COLOR.mint, "right");
      y += 26;
    }
    if (summary.sent.length > MOST_SENT) {
      write(`dan ${summary.sent.length - MOST_SENT} transfer lagi`, LEFT + 26, y, font(500, 13), COLOR.soft);
      y += 26;
    }
    y -= 8;
  }

  y += 30;
  title(summary.sent.length > 0 ? "Yang bayar duluan" : "Yang sudah bayar duluan");
  y += 10;
  for (const { name, paid, items } of summary.payers) {
    const paidText = formatRupiah(paid);
    write(shorten(name, font(700, 15), RIGHT - LEFT - measure(font(700, 15))(paidText) - 12), LEFT, y, font(700, 15), COLOR.ink);
    write(paidText, RIGHT, y, font(700, 15), COLOR.ink, "right");
    const detail = items.length === 1 && !items[0].item && !items[0].note ? "" : items
      .map(({ item, amount, note }) => `${item || "patungan"}${items.length > 1 ? ` ${formatRupiah(amount)}` : ""}${note ? ` (${note})` : ""}`).join(", ");
    for (const line of detail ? wrapText(measure(font(500, 13)), detail, RIGHT - LEFT) : []) {
      y += 18;
      write(line, LEFT, y, font(500, 13), COLOR.soft);
    }
    y += 26;
  }

  if (!summary.isEven) {
    y += 18;
    title("Bagian masing-masing");
    y += 10;
    for (const { key, name, share } of summary.balances) {
      dot(key, name, LEFT + 10, y - 5, 10);
      write(shorten(name, font(600, 14), 170), LEFT + 28, y, font(600, 14), COLOR.ink);
      write(formatRupiah(share), RIGHT, y, font(600, 14), COLOR.ink, "right");
      y += 27;
    }
  }

  if (!summary.isComplete) {
    y += 6;
    write("Belum lengkap, masih ada yang perlu dicek.", LEFT, y, font(700, 13), COLOR.plum);
    y += 20;
  }
  const lineAt = y + 2;
  steps.push(() => {
    context.fillStyle = COLOR.line;
    context.fillRect(LEFT, lineAt, RIGHT - LEFT, 1);
  });
  write(`dihitung di ${address}`, WIDTH / 2, y + 26, font(500, 12), COLOR.soft, "center");
  return { steps, height: y + 46 };
}

function circle(context, x, y, radius) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

function drawHeader(context) {
  context.fillStyle = COLOR.coral;
  context.fillRect(0, 0, WIDTH, 118);
  for (let x = 12; x < WIDTH; x += 24) circle(context, x, 118, 12);
  context.fillStyle = COLOR.ink;
  circle(context, RIGHT - 18, 40, 15);
  context.fillStyle = COLOR.sun;
  circle(context, RIGHT - 38, 40, 15);
}

function drawTicket(context, x, y, width, height) {
  const radius = 12;
  context.save();
  context.shadowColor = "rgba(50, 21, 56, .18)";
  context.shadowBlur = 6;
  context.shadowOffsetY = 3;
  context.fillStyle = COLOR.white;
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.lineTo(x + width, y + height / 2 - 7);
  context.arc(x + width, y + height / 2, 7, -Math.PI / 2, Math.PI / 2, true);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.lineTo(x, y + height / 2 + 7);
  context.arc(x, y + height / 2, 7, Math.PI / 2, -Math.PI / 2, true);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
  context.fill();
  context.restore();
}

/** "Budi Santoso Wijaya" becomes "Budi Sa…Wijaya": with two Budis the end says which one it is. */
export function shortenMiddle(text, fits) {
  const letters = [...text];
  for (let left = letters.length - 1; left > 2; left--) {
    const end = Math.ceil(left / 2);
    const short = `${letters.slice(0, left - end).join("").trimEnd()}…${letters.slice(-end).join("").trimStart()}`;
    if (fits(short)) return short;
  }
  return `${letters[0]}…${letters.at(-1)}`;
}

// A short name leaves its room to the other one.
function shortenPair(from, to, half, shorten, measure) {
  const [a, b] = [measure(from), measure(to)];
  const roomFrom = Math.max(half, 2 * half - b);
  const roomTo = Math.max(half, 2 * half - a);
  return [shorten(from, roomFrom), shorten(to, roomTo)];
}

function drawCheck(context, x, y) {
  context.fillStyle = COLOR.mint;
  circle(context, x, y, 9);
  context.strokeStyle = COLOR.white;
  context.lineWidth = 2;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(x - 4, y);
  context.lineTo(x - 1, y + 3.5);
  context.lineTo(x + 4, y - 3.5);
  context.stroke();
}

function drawArrow(context, x, y) {
  context.strokeStyle = COLOR.coral;
  context.lineWidth = 3;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(x + 17, y);
  context.moveTo(x + 11, y - 6);
  context.lineTo(x + 17, y);
  context.lineTo(x + 11, y + 6);
  context.stroke();
}
