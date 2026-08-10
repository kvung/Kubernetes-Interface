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

export function formatCpu(millicores: number): string {
  if (millicores === 0) return "0";
  if (millicores < 1000) return `${millicores}m`;
  const cores = millicores / 1000;
  return cores % 1 === 0 ? `${cores}` : cores.toFixed(2).replace(/0+$/, "");
}

export function formatMemory(bytes: number): string {
  if (bytes === 0) return "0";
  const units = ["B", "Ki", "Mi", "Gi", "Ti", "Pi"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value >= 100 || value % 1 === 0 ? Math.round(value) : value.toFixed(1)}${units[unit]}`;
}

export function percent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.min(100, Math.round((part / whole) * 100));
}
