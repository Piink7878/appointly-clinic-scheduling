import { config } from '../shared/config';
import { prisma } from '../shared/database';
import { logger } from '../shared/utils/logger';
import { SmtpEmailAdapter } from '../modules/notifications/smtp';
import { NotificationWorker, PrismaNotificationRepository } from '../modules/notifications/worker';

async function main(): Promise<void> {
  try {
    const adapter = SmtpEmailAdapter.fromJson(config.smtpConfigJson);
    const worker = new NotificationWorker(new PrismaNotificationRepository(prisma), adapter);
    logger.info('Notification job completed:', await worker.run());
  } catch (error) {
    logger.error('Notification job failed:', error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void main();
