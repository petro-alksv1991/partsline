import { Prisma } from "@prisma/client";

export class HandleError {
  static handlePrismaError(error: unknown): {
    message: string;
    code?: string;
    meta?: any;
  } {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      switch (error.code) {
        case "P2002":
          const fields = error.meta?.target as string[];
          return {
            message: `Такий запис існує ${fields?.join(", ")}`,
            code: error?.code,
          };
        case "P2025":
          return {
            message: `Запис не знайдено ${error?.code}`,
            code: error?.code,
          };
        case "P2003":
          return {
            message: `Помилка звʼязку між таблицям ${error?.code}`,
            code: error?.code,
          };
        default:
          return {
            message: `Помилка PrismaClientKnownRequestError ${error?.code}`,
            code: error?.code,
          };
      }
    }

    if (error instanceof Prisma.PrismaClientValidationError) {
      return { message: "Невалідні дані" };
    }

    if (error instanceof Prisma.PrismaClientInitializationError) {
      return { message: "Помилка підключення до БД" };
    }

    if (error instanceof Prisma.PrismaClientRustPanicError) {
      return { message: "Критична помилка сервера" };
    }

    return { message: "Невідома помилка" };
  }
}
