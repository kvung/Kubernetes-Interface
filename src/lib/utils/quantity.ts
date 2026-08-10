const BINARY: Record<string, number> = {
  Ki: 1024,
  Mi: 1024 ** 2,
  Gi: 1024 ** 3,
  Ti: 1024 ** 4,
  Pi: 1024 ** 5,
  Ei: 1024 ** 6,
};

const DECIMAL: Record<string, number> = {
  n: 1e-9,
  u: 1e-6,
  m: 1e-3,
  "": 1,
  k: 1e3,
  M: 1e6,
  G: 1e9,
  T: 1e12,
  P: 1e15,
  E: 1e18,
};

export function parseQuantity(value: string | undefined | null): number {
  if (!value) return 0;

  const match = /^([+-]?[0-9.]+)([a-zA-Z]*)$/.exec(value.trim());
  if (!match) {
    const plain = Number(value);
    return Number.isFinite(plain) ? plain : 0;
  }

  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return 0;

  const suffix = match[2];
  if (suffix in BINARY) return amount * BINARY[suffix];
  if (suffix in DECIMAL) return amount * DECIMAL[suffix];
  return amount;
}

export function parseCpuToMillicores(value: string | undefined | null): number {
  return Math.round(parseQuantity(value) * 1000);
}

function trimZeros(value: string): string {
  return value.includes(".") ? value.replace(/\.?0+$/, "") : value;
}

export function formatCpu(millicores: number): string {
  if (millicores === 0) return "0";

  const magnitude = Math.abs(millicores);

  if (magnitude >= 1000) return trimZeros((millicores / 1000).toFixed(2));
  if (magnitude >= 10) return `${Math.round(millicores)}m`;
  if (magnitude >= 1) return `${trimZeros(millicores.toFixed(1))}m`;
  if (magnitude >= 0.01) return `${trimZeros(millicores.toFixed(2))}m`;

  return "<0.01m";
}

export function formatMemory(bytes: number): string {
  if (bytes === 0) return "0";

  const units = ["B", "Ki", "Mi", "Gi", "Ti", "Pi"];
  let value = bytes;
  let unit = 0;

  while (Math.abs(value) >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }

  if (unit === 0) return `${Math.round(value)}B`;
  return `${trimZeros(value.toFixed(2))}${units[unit]}`;
}

export function formatRate(bytesPerSecond: number): string {
  if (bytesPerSecond === 0) return "0/s";
  if (Math.abs(bytesPerSecond) < 1) return "<1B/s";
  return `${formatMemory(bytesPerSecond)}/s`;
}

export function percent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.min(100, Math.round((part / whole) * 100));
}
