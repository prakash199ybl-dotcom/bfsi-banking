function splitEqually(total, parts) {
  if (!Number.isInteger(parts) || parts < 1) return [];
  const cents = Math.round(Number(total) * 100);
  const base = Math.floor(cents / parts);
  const extra = cents - base * parts;
  return Array.from({ length: parts }, (_, index) => (base + (index < extra ? 1 : 0)) / 100);
}

module.exports = { splitEqually };
