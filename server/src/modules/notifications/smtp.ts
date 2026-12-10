import nodemailer from 'nodemailer';
import { z } from 'zod';

const smtpConfigSchema = z.object({
  host: z.string().trim().min(1),
  port: z.number().int().min(1).max(65535),
  username: z.string().min(1),
  password: z.string().min(1),
  from: z.string().email(),
  secure: z.boolean().optional(),
});

export interface SmtpConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  from: string;
  secure?: boolean;
}

export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
  messageId: string;
}

export interface SmtpMailOptions extends OutboundEmail {
  from: string;
}

interface SmtpMailResult {
  accepted: Array<string | { address: string }>;
}

export interface SmtpTransport {
  sendMail(message: SmtpMailOptions): Promise<SmtpMailResult>;
}

export type SmtpTransportFactory = (config: SmtpConfig) => SmtpTransport;

export class SmtpDeliveryError extends Error {
  constructor(message: string, readonly definitive: boolean) {
    super(message);
    this.name = 'SmtpDeliveryError';
  }
}

function createNodemailerTransport(config: SmtpConfig): SmtpTransport {
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure ?? config.port === 465,
    requireTLS: !(config.secure ?? config.port === 465),
    auth: { user: config.username, pass: config.password },
    tls: { rejectUnauthorized: true },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  return {
    sendMail: async (message) => {
      const result = await transport.sendMail(message);
      return { accepted: result.accepted };
    },
  };
}

function hasSmtpResponseCode(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('responseCode' in error)) return false;
  return typeof error.responseCode === 'number';
}

export class SmtpEmailAdapter {
  private constructor(private readonly config: SmtpConfig, private readonly transport: SmtpTransport) {}

  static fromJson(configuration: string | undefined, transportFactory: SmtpTransportFactory = createNodemailerTransport): SmtpEmailAdapter {
    if (!configuration) throw new Error('SMTP_CONFIG_JSON must be configured for notification delivery.');
    let value: unknown;
    try {
      value = JSON.parse(configuration);
    } catch {
      throw new Error('SMTP_CONFIG_JSON must contain valid JSON.');
    }

    const config = smtpConfigSchema.parse(value);
    return new SmtpEmailAdapter(config, transportFactory(config));
  }

  async send(message: OutboundEmail): Promise<void> {
    try {
      const result = await this.transport.sendMail({ ...message, from: this.config.from });
      const accepted = result.accepted.some((recipient) =>
        (typeof recipient === 'string' ? recipient : recipient.address).toLowerCase() === message.to.toLowerCase()
      );
      if (!accepted) throw new SmtpDeliveryError('SMTP did not accept the recipient.', true);
    } catch (error) {
      if (error instanceof SmtpDeliveryError) throw error;
      if (hasSmtpResponseCode(error)) {
        throw new SmtpDeliveryError('SMTP rejected the message.', true);
      }
      throw new SmtpDeliveryError('SMTP delivery outcome is unknown.', false);
    }
  }
}
