// Amounts the way people in Indonesia write them.
const dots = (value) => String(Math.abs(value)).replace(/\B(?=(?:\d{3})+$)/g, ".");

export const formatRupiah = (value) => `Rp ${value < 0 ? "-" : ""}${dots(value)}`;
