import assert from "node:assert/strict";
import test from "node:test";

import {
  createOtpEmailSender,
  OtpEmailConfigurationError,
  type OtpEmailTransportFactory,
} from "./otp-email.ts";

const smtpEnvironment = {
  SMTP_HOST: "smtp.gmail.com",
  SMTP_PORT: "587",
  SMTP_USER: "sender@example.test",
  SMTP_PASS: "unit-test-app-password",
  SMTP_FROM: "MediCare+ <sender@example.test>",
};

test("does not construct a transport when SMTP settings are absent", async () => {
  let transportCreated = false;
  const send = createOtpEmailSender({}, () => {
    transportCreated = true;
    return { sendMail: async () => undefined };
  });

  await assert.rejects(send({
    to: "patient@example.test",
    recipientName: "Patient",
    code: "123456",
  }), OtpEmailConfigurationError);
  assert.equal(transportCreated, false);
});

test("uses STARTTLS settings and sends the expected minimal verification email", async () => {
  let transportOptions: Parameters<OtpEmailTransportFactory>[0] | undefined;
  let sentMessage:
    | {
        from: string;
        to: string;
        subject: string;
        text: string;
        html: string;
      }
    | undefined;

  const send = createOtpEmailSender(smtpEnvironment, (options) => {
    transportOptions = options;
    return {
      sendMail: async (message) => {
        sentMessage = message;
      },
    };
  });

  await send({
    to: "patient@example.test",
    recipientName: "<Patient>",
    code: "123456",
  });

  assert.equal(transportOptions?.host, "smtp.gmail.com");
  assert.equal(transportOptions?.port, 587);
  assert.equal(transportOptions?.secure, false);
  assert.equal(transportOptions?.requireTLS, true);
  assert.equal(sentMessage?.to, "patient@example.test");
  assert.equal(sentMessage?.subject, "Verifikasi Akun MediCare+");
  assert.match(sentMessage?.text ?? "", /berlaku selama 10 menit/);
  assert.match(sentMessage?.text ?? "", /Jangan bagikan kode ini/);
  assert.match(sentMessage?.html ?? "", /&lt;Patient&gt;/);
  assert.match(sentMessage?.html ?? "", />123456</);
  assert.doesNotMatch(sentMessage?.html ?? "", /password|kesehatan/i);
});

test("propagates SMTP transport failures to the route for safe handling", async () => {
  const send = createOtpEmailSender(smtpEnvironment, () => ({
    sendMail: async () => {
      throw new Error("SMTP failure");
    },
  }));

  await assert.rejects(
    send({
      to: "patient@example.test",
      recipientName: "Patient",
      code: "123456",
    }),
    /SMTP failure/,
  );
});
