// Видалення акаунта користувача (вимога Google Play / App Store + RGPD).
// Адреси, кошики, push-токени і токени скидання/підтвердження видаляються каскадом разом з User.
// Session і Order не мають onDelete: Cascade: сесії видаляємо явно, а замовлення відв'язуємо
// (userId = null) і зберігаємо, бо їх треба тримати для бухгалтерії (10 років).
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';

export async function verifyUserPassword(userId: string, password: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  return !!user?.passwordHash && (await bcrypt.compare(password, user.passwordHash));
}

export async function deleteUserAccount(userId: string): Promise<void> {
  await prisma.$transaction([
    prisma.session.deleteMany({ where: { userId } }),
    prisma.order.updateMany({ where: { userId }, data: { userId: null } }),
    prisma.user.delete({ where: { id: userId } }),
  ]);
}
