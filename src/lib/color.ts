function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

// Random hue every time, but saturation/lightness kept in a vivid, legible
// band so the result never washes out against light or dark card surfaces.
export function randomColor(): string {
  const hue = Math.floor(Math.random() * 360);
  const saturation = 55 + Math.floor(Math.random() * 25);
  const lightness = 42 + Math.floor(Math.random() * 16);
  return hslToHex(hue, saturation, lightness);
}

// Deterministic color for entities that don't persist their own — spaced by
// the golden angle so adjacent ids stay visually distinct.
export function colorFromId(id: number): string {
  const hue = (id * 137.508) % 360;
  return hslToHex(hue, 65, 50);
}
