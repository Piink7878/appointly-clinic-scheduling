import { describe, expect, it } from 'vitest';
import {
  SmtpEmailAdapter,
  type SmtpConfig,
  type SmtpMailOptions,
  type SmtpTransport,
} from '../../../src/modules/notifications/smtp';

const configuration = JSON.stringify({
  host: 'smtp.example.test',
  port: 587,
  username: 'mailer',
  password: 'local-test-password',
  from: 'appointments@example.test',
});

describe('SmtpEmailAdapter', () => {
  it('creates a transport from runtime configuration and sends from the configured address', async () => {
    let receivedConfig: SmtpConfig | undefined;
    let receivedMessage: SmtpMailOptions | undefined;
    const adapter = SmtpEmailAdapter.fromJson(configuration, (config) => {
      receivedConfig = config;
      const transport: SmtpTransport = {
        sendMail: async (message) => {
          receivedMessage = message;
          return { accepted: [message.to] };
        },
      };
      return transport;
    });

    await adapter.send({
      to: 'patient@example.test',
      subject: 'Appointment confirmed',
      text: 'Your appointment is confirmed.',
      messageId: '<test@appointly.local>',
    });

    expect(receivedConfig).toMatchObject({ host: 'smtp.example.test', port: 587, username: 'mailer' });
    expect(receivedMessage).toMatchObject({
      from: 'appointments@example.test',
      to: 'patient@example.test',
      messageId: '<test@appointly.local>',
    });
  });

  it('rejects missing, invalid, and malformed runtime configuration', () => {
    expect(() => SmtpEmailAdapter.fromJson(undefined)).toThrow('SMTP_CONFIG_JSON must be configured');
    expect(() => SmtpEmailAdapter.fromJson('{')).toThrow('SMTP_CONFIG_JSON must contain valid JSON');
    expect(() => SmtpEmailAdapter.fromJson(JSON.stringify({ host: 'smtp.example.test' }))).toThrow();
  });

  it('classifies SMTP rejections as definitive and network failures as uncertain', async () => {
    const makeAdapter = (sendMail: SmtpTransport['sendMail']) =>
      SmtpEmailAdapter.fromJson(configuration, () => ({ sendMail }));
    const message = {
      to: 'patient@example.test',
      subject: 'Appointment confirmed',
      text: 'Your appointment is confirmed.',
      messageId: '<test@appointly.local>',
    };

    const rejected = makeAdapter(async () => ({ accepted: [] }));
    await expect(rejected.send(message)).rejects.toMatchObject({ name: 'SmtpDeliveryError', definitive: true });

    const temporaryFailure = makeAdapter(async () => {
      throw Object.assign(new Error('temporary rejection'), { responseCode: 451 });
    });
    await expect(temporaryFailure.send(message)).rejects.toMatchObject({ name: 'SmtpDeliveryError', definitive: true });

    const unknownOutcome = makeAdapter(async () => {
      throw new Error('connection reset');
    });
    await expect(unknownOutcome.send(message)).rejects.toMatchObject({ name: 'SmtpDeliveryError', definitive: false });
  });
});
