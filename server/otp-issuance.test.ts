import assert from "node:assert/strict";
import test from "node:test";

import { sendOtpAndActivate, type OtpEntry } from "./otp-issuance.ts";

const key = "register:patient@example.test";

function makeEntry(code: string, overrides: Partial<OtpEntry> = {}): OtpEntry {
  return {
    code,
    email: "patient@example.test",
    purpose: "register",
    expiresAt: Date.now() + 10 * 60_000,
    attempts: 0,
    ...overrides,
  };
}

test("replaces the active OTP only after the new email is accepted", async () => {
  const otpStore = new Map([[key, makeEntry("111111")]]);
  const sentCodes: string[] = [];

  const activated = await sendOtpAndActivate(
    otpStore,
    key,
    () => makeEntry("222222"),
    async (entry) => {
      sentCodes.push(entry.code);
      return true;
    },
  );

  assert.equal(activated, true);
  assert.deepEqual(sentCodes, ["222222"]);
  assert.equal(otpStore.get(key)?.code, "222222");
  assert.notEqual(otpStore.get(key)?.code, "111111");
});

test("preserves the previous OTP and its state when sending fails", async () => {
  const previousEntry = makeEntry("111111", {
    expiresAt: Date.now() + 60_000,
    attempts: 3,
  });
  const otpStore = new Map([[key, previousEntry]]);

  const activated = await sendOtpAndActivate(
    otpStore,
    key,
    () => makeEntry("222222"),
    async () => false,
  );

  assert.equal(activated, false);
  assert.equal(otpStore.get(key), previousEntry);
  assert.deepEqual(otpStore.get(key), {
    code: "111111",
    email: "patient@example.test",
    purpose: "register",
    expiresAt: previousEntry.expiresAt,
    attempts: 3,
  });
});

test("leaves no active OTP when sending fails and no previous OTP exists", async () => {
  const otpStore = new Map<string, OtpEntry>();

  const activated = await sendOtpAndActivate(
    otpStore,
    key,
    () => makeEntry("222222"),
    async () => false,
  );

  assert.equal(activated, false);
  assert.equal(otpStore.has(key), false);
});

test("keeps the previous code eligible for the existing verifier after send failure", async () => {
  const previousEntry = makeEntry("111111", {
    expiresAt: Date.now() + 60_000,
    attempts: 2,
  });
  const otpStore = new Map([[key, previousEntry]]);

  await sendOtpAndActivate(
    otpStore,
    key,
    () => makeEntry("222222"),
    async () => false,
  );

  const activeEntry = otpStore.get(key);
  assert.ok(activeEntry);
  assert.equal(activeEntry.code, "111111");
  assert.ok(Date.now() < activeEntry.expiresAt);
  assert.ok(activeEntry.attempts < 5);
});

test("activates only the new code after a successful resend", async () => {
  const otpStore = new Map([[key, makeEntry("111111")]]);

  await sendOtpAndActivate(
    otpStore,
    key,
    () => makeEntry("222222"),
    async (entry) => entry.code === "222222",
  );

  const activeEntry = otpStore.get(key);
  assert.equal(activeEntry?.code, "222222");
  assert.notEqual(activeEntry?.code, "111111");
});

test("serializes concurrent sends for the same key and leaves the last sent code active", async () => {
  const otpStore = new Map<string, OtpEntry>();
  const sentCodes: string[] = [];
  let activeSends = 0;
  let maxConcurrentSends = 0;
  let releaseFirstSend!: () => void;
  let signalFirstSendStarted!: () => void;
  const firstSendGate = new Promise<void>((resolve) => {
    releaseFirstSend = resolve;
  });
  const firstSendStarted = new Promise<void>((resolve) => {
    signalFirstSendStarted = resolve;
  });

  const send = async (entry: OtpEntry): Promise<boolean> => {
    activeSends += 1;
    maxConcurrentSends = Math.max(maxConcurrentSends, activeSends);
    sentCodes.push(entry.code);
    if (entry.code === "111111") {
      signalFirstSendStarted();
      await firstSendGate;
    }
    activeSends -= 1;
    return true;
  };

  const first = sendOtpAndActivate(otpStore, key, () => makeEntry("111111"), send);
  await firstSendStarted;
  const second = sendOtpAndActivate(otpStore, key, () => makeEntry("222222"), send);

  try {
    assert.deepEqual(sentCodes, ["111111"]);
  } finally {
    releaseFirstSend();
  }

  const results = await Promise.all([first, second]);
  assert.deepEqual(results, [true, true]);
  assert.deepEqual(sentCodes, ["111111", "222222"]);
  assert.equal(maxConcurrentSends, 1);
  assert.equal(otpStore.get(key)?.code, sentCodes[sentCodes.length - 1]);
});
