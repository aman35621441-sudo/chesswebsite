import { connect } from 'cloudflare:sockets';

export interface WorkerSmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
}

export interface WorkerMailAttachment {
  filename: string;
  contentType: string;
  content: string;
}

export interface WorkerMailMessage {
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: WorkerMailAttachment[];
}

export interface WorkerMailResult {
  sent: boolean;
  mailStatus: 'sent_zoho_smtp' | 'stored_smtp_unconfigured' | 'smtp_error';
  errorMessage?: string;
}

function toBase64Utf8(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64');
}

export async function sendZohoSmtpWorker(
  config: WorkerSmtpConfig,
  msg: WorkerMailMessage
): Promise<WorkerMailResult> {
  if (!config.user || !config.pass) {
    return {
      sent: false,
      mailStatus: 'stored_smtp_unconfigured',
      errorMessage: 'ZOHO_SMTP_USER / ZOHO_SMTP_PASS are not configured on Cloudflare Worker.',
    };
  }

  const host = config.host || 'smtp.zoho.in';
  const port = Number(config.port) || 465;

  const socket = connect(
    { hostname: host, port },
    { secureTransport: port === 465 ? 'on' : 'off' }
  );

  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';

  async function readResponse(): Promise<{ code: number; text: string }> {
    while (true) {
      const lines = buffer.split('\r\n');
      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i];
        // Final line of SMTP reply has space after 3-digit code (e.g. "250 OK")
        if (/^\d{3} /.test(line)) {
          const code = Number(line.slice(0, 3));
          const full = lines.slice(0, i + 1).join('\n');
          buffer = lines.slice(i + 1).join('\r\n');
          return { code, text: full };
        }
      }
      const { value, done } = await reader.read();
      if (done) {
        throw new Error('SMTP connection closed unexpectedly.');
      }
      buffer += decoder.decode(value, { stream: true });
    }
  }

  async function sendCmd(cmd: string, expectedCodes: number[]): Promise<void> {
    await writer.write(encoder.encode(`${cmd}\r\n`));
    const res = await readResponse();
    if (!expectedCodes.includes(res.code)) {
      throw new Error(`SMTP error (${res.code}): ${res.text}`);
    }
  }

  try {
    const greeting = await readResponse();
    if (greeting.code !== 220) {
      throw new Error(`Unexpected SMTP greeting (${greeting.code}): ${greeting.text}`);
    }

    await sendCmd('EHLO chessknightclub.in', [250]);
    await sendCmd('AUTH LOGIN', [334]);
    await sendCmd(toBase64Utf8(config.user), [334]);
    await sendCmd(toBase64Utf8(config.pass), [235]);
    await sendCmd(`MAIL FROM:<${config.user}>`, [250]);
    await sendCmd(`RCPT TO:<${msg.to}>`, [250, 251]);
    await sendCmd('DATA', [354]);

    const boundary = `ckc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const altBoundary = `ckc_alt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const attachments = msg.attachments ?? [];
    const hasAttachments = attachments.length > 0;
    const mimeParts = [
      `From: "Chess Knight Club" <${config.user}>`,
      `To: <${msg.to}>`,
      `Reply-To: <${msg.replyTo || config.user}>`,
      `Subject: =?UTF-8?B?${toBase64Utf8(msg.subject)}?=`,
      'MIME-Version: 1.0',
      hasAttachments
        ? `Content-Type: multipart/mixed; boundary="${boundary}"`
        : msg.html
          ? `Content-Type: multipart/alternative; boundary="${boundary}"`
          : 'Content-Type: text/plain; charset="UTF-8"',
      '',
    ];

    if (hasAttachments) {
      if (msg.html) {
        mimeParts.push(
          `--${boundary}`,
          `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
          '',
          `--${altBoundary}`,
          'Content-Type: text/plain; charset="UTF-8"',
          'Content-Transfer-Encoding: base64',
          '',
          toBase64Utf8(msg.text),
          '',
          `--${altBoundary}`,
          'Content-Type: text/html; charset="UTF-8"',
          'Content-Transfer-Encoding: base64',
          '',
          toBase64Utf8(msg.html),
          '',
          `--${altBoundary}--`
        );
      } else {
        mimeParts.push(
          `--${boundary}`,
          'Content-Type: text/plain; charset="UTF-8"',
          'Content-Transfer-Encoding: base64',
          '',
          toBase64Utf8(msg.text)
        );
      }

      for (const att of attachments) {
        mimeParts.push(
          '',
          `--${boundary}`,
          `Content-Type: ${att.contentType}; name="${att.filename}"`,
          `Content-Disposition: attachment; filename="${att.filename}"`,
          'Content-Transfer-Encoding: base64',
          '',
          toBase64Utf8(att.content)
        );
      }
      mimeParts.push('', `--${boundary}--`);
    } else if (msg.html) {
      mimeParts.push(
        `--${boundary}`,
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: base64',
        '',
        toBase64Utf8(msg.text),
        '',
        `--${boundary}`,
        'Content-Type: text/html; charset="UTF-8"',
        'Content-Transfer-Encoding: base64',
        '',
        toBase64Utf8(msg.html),
        '',
        `--${boundary}--`
      );
    } else {
      mimeParts.push(msg.text);
    }

    // Dot-stuff lines starting with "."
    const rawBody = mimeParts
      .join('\r\n')
      .replace(/^\./gm, '..');

    await sendCmd(`${rawBody}\r\n.`, [250]);
    await sendCmd('QUIT', [221]).catch(() => undefined);

    return { sent: true, mailStatus: 'sent_zoho_smtp' };
  } catch (err) {
    return {
      sent: false,
      mailStatus: 'smtp_error',
      errorMessage: err instanceof Error ? err.message : 'Zoho SMTP delivery failed.',
    };
  } finally {
    try {
      await socket.close();
    } catch {
      // ignore close error
    }
  }
}
