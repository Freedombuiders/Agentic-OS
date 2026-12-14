export const pad = (n: number, w: number): string => String(n).padStart(w, '0');
export const customerCode = (n: number): string => `KH-${pad(n, 5)}`;
export const orderCode = (n: number): string => `ĐH-${n}`;
export const paymentCode = (n: number): string => `#${pad(n, 7)}`;
export const cardCode = (n: number): string => `THE-LT-${n}`;
export const serviceCode = (n: number): string => `DV-${pad(n, 5)}`;
export const productCode = (n: number): string => `SP-${pad(n, 5)}`;
export const staffCode = (n: number): string => `NV-${pad(n, 5)}`;
