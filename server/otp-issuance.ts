export type OtpPurpose = "register" | "reset";

export interface OtpEntry {
  code: string;
  email: string;
  purpose: OtpPurpose;
  expiresAt: number;
  attempts: number;
}

const issuanceTails = new Map<string, Promise<void>>();

export async function sendOtpAndActivate(
  otpStore: Map<string, OtpEntry>,
  key: string,
  createEntry: () => OtpEntry,
  send: (entry: OtpEntry) => Promise<boolean>,
): Promise<boolean> {
  return withKeyLock(key, async () => {
    const entry = createEntry();
    if (!(await send(entry))) return false;

    otpStore.set(key, entry);
    return true;
  });
}

async function withKeyLock<T>(key: string, operation: () => Promise<T>): Promise<T> {
  const previous = issuanceTails.get(key) ?? Promise.resolve();
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = previous.then(() => barrier);
  issuanceTails.set(key, tail);

  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (issuanceTails.get(key) === tail) issuanceTails.delete(key);
  }
}
