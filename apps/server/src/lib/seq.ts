// Duyệt mảng TUẦN TỰ với callback async (giữ đúng thứ tự như vòng lặp đồng bộ cũ). Sinh ra khi chuyển AIOS sang
// Postgres: mã cũ arr.map(r => db...) nay là await seqMap(arr, async r => await db...).
export async function seqMap<T, U>(arr: readonly T[], fn: (x: T, i: number, a: readonly T[]) => Promise<U> | U): Promise<U[]> {
  const out: U[] = [];
  for (let i = 0; i < arr.length; i++) out.push(await fn(arr[i]!, i, arr));
  return out;
}

export async function seqEach<T>(arr: Iterable<T>, fn: (x: T, i: number) => Promise<unknown> | unknown): Promise<void> {
  let i = 0;
  for (const x of arr) await fn(x, i++);
}

export async function seqFilter<T>(arr: readonly T[], fn: (x: T, i: number) => Promise<unknown> | unknown): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < arr.length; i++) if (await fn(arr[i]!, i)) out.push(arr[i]!);
  return out;
}

export async function seqSome<T>(arr: readonly T[], fn: (x: T, i: number) => Promise<unknown> | unknown): Promise<boolean> {
  for (let i = 0; i < arr.length; i++) if (await fn(arr[i]!, i)) return true;
  return false;
}

export async function seqEvery<T>(arr: readonly T[], fn: (x: T, i: number) => Promise<unknown> | unknown): Promise<boolean> {
  for (let i = 0; i < arr.length; i++) if (!(await fn(arr[i]!, i))) return false;
  return true;
}

export async function seqFind<T>(arr: readonly T[], fn: (x: T, i: number) => Promise<unknown> | unknown): Promise<T | undefined> {
  for (let i = 0; i < arr.length; i++) if (await fn(arr[i]!, i)) return arr[i];
  return undefined;
}

export async function seqFlatMap<T, U>(arr: readonly T[], fn: (x: T, i: number) => Promise<U | readonly U[]> | U | readonly U[]): Promise<U[]> {
  const out: U[] = [];
  for (let i = 0; i < arr.length; i++) {
    const r = await fn(arr[i]!, i);
    if (Array.isArray(r)) out.push(...(r as U[]));
    else out.push(r as U);
  }
  return out;
}
