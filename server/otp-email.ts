import nodemailer from "nodemailer";

export interface OtpEmailRequest {
  to: string;
  recipientName: string;
  code: string;
}

interface SmtpOptions {
  host: string;
  port: number;
  secure: false;
  requireTLS: true;
  auth: {
    user: string;
    pass: string;
  };
}

interface OtpEmailMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

interface OtpEmailTransport {
  sendMail(message: OtpEmailMessage): Promise<unknown>;
}

export type OtpEmailTransportFactory = (
  options: SmtpOptions,
) => OtpEmailTransport;

export class OtpEmailConfigurationError extends Error {
  constructor() {
    super("SMTP configuration is incomplete or invalid.");
    this.name = "OtpEmailConfigurationError";
  }
}

const defaultTransportFactory: OtpEmailTransportFactory = (options) =>
  nodemailer.createTransport(options);

export function createOtpEmailSender(
  env: Readonly<Record<string, string | undefined>> = process.env,
  transportFactory: OtpEmailTransportFactory = defaultTransportFactory,
): (request: OtpEmailRequest) => Promise<void> {
  return async ({ to, recipientName, code }) => {
    const options = getSmtpOptions(env);
    const from = requiredEnvironmentValue(env, "SMTP_FROM");
    const transport = transportFactory(options);
    const safeName = escapeHtml(recipientName);
    const safeCode = escapeHtml(code);

    await transport.sendMail({
      from,
      to,
      subject: "Verifikasi Akun MediCare+",
      text: [
        `Halo ${recipientName},`,
        "",
        "Kami menerima permintaan pendaftaran akun MediCare+.",
        `Kode OTP Anda: ${code}`,
        "Kode ini berlaku selama 10 menit.",
        "Jangan bagikan kode ini kepada siapa pun.",
        "",
        "Salam,",
        "Tim MediCare+",
      ].join("\n"),
      html: `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Verifikasi Akun MediCare+</title>
  </head>
  <body style="margin:0;padding:24px 12px;background:#F5F8FC;font-family:Arial,Helvetica,sans-serif;color:#173B4D;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #E1E8EF;border-radius:16px;">
      <tr>
        <td style="padding:32px 24px;">
          <h1 style="margin:0 0 24px;font-size:22px;line-height:1.3;color:#087E8B;">Verifikasi Akun MediCare+</h1>
          <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">Halo ${safeName},</p>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;">Kami menerima permintaan pendaftaran akun MediCare+. Gunakan kode berikut untuk memverifikasi akun Anda:</p>
          <p style="margin:0 0 20px;padding:16px;background:#E8F5F7;border-radius:12px;text-align:center;font-family:monospace;font-size:30px;font-weight:700;letter-spacing:8px;color:#173B4D;">${safeCode}</p>
          <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">Kode ini berlaku selama 10 menit.</p>
          <p style="margin:0;font-size:14px;line-height:1.6;">Jangan bagikan kode ini kepada orang lain. Tim MediCare+ tidak akan meminta kode OTP Anda.</p>
          <p style="margin:24px 0 0;font-size:14px;line-height:1.6;">Salam,<br><strong>Tim MediCare+</strong></p>
        </td>
      </tr>
    </table>
  </body>
</html>`,
    });
  };
}

const sendOtpEmail = createOtpEmailSender();

export { sendOtpEmail };

function getSmtpOptions(
  env: Readonly<Record<string, string | undefined>>,
): SmtpOptions {
  const host = requiredEnvironmentValue(env, "SMTP_HOST");
  const portValue = requiredEnvironmentValue(env, "SMTP_PORT");
  const port = Number(portValue);
  const user = requiredEnvironmentValue(env, "SMTP_USER");
  const pass = requiredEnvironmentValue(env, "SMTP_PASS").replace(/\s/g, "");

  if (!Number.isInteger(port) || port < 1 || port > 65_535 || pass.length === 0) {
    throw new OtpEmailConfigurationError();
  }

  return {
    host,
    port,
    secure: false,
    requireTLS: true,
    auth: { user, pass },
  };
}

function requiredEnvironmentValue(
  env: Readonly<Record<string, string | undefined>>,
  key: string,
): string {
  const value = env[key]?.trim();
  if (!value) throw new OtpEmailConfigurationError();
  return value;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return character;
    }
  });
}
