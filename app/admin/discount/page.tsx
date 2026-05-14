import { prisma } from "@/lib/prisma";
import { Discount } from "@prisma/client";
import DiscountForm from "./DiscountForm";
import * as z from "zod";
import { HandleError } from "@/utils/common/handle-error.utils";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { StatusAction } from "@/utils/common/status-action.utils";
import logger from "@/lib/logger";

const schema = z.object({
  percent: z
    .number({ message: "Поле обовязкове" })
    .gte(0)
});

export default async function DiscountPage() {
  const discount: Discount = await prisma.discount.findFirst();

  async function handleAction(formData: FormData) {
    "use server";
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      logger.warn("handleAction [discount]: unauthenticated access attempt");
      redirect("/admin/login");
    }

    const discountNumber = Number(formData.get("discount")) || 0;

    const validate = schema.safeParse({
      percent: discountNumber,
    });

    if (!validate.success) {
      const message = validate?.error?.issues[0]?.message;
      logger.warn({ userId: session.user.id, discountNumber, message }, "handleAction [discount]: validation failed");
      return {
        status: "ERROR",
        message,
      };
    }

    logger.info({ userId: session.user.id, discountNumber, isUpdate: !!discount }, "handleAction [discount]: saving discount");
    try {
      if (discount) {
        await prisma.discount.updateMany({
          data: {
            percent: discountNumber,
          },
        });
        logger.info({ userId: session.user.id, discountNumber }, "handleAction [discount]: discount updated");
      } else {
        await prisma.discount.create({
          data: {
            percent: discountNumber,
          },
        });
        logger.info({ userId: session.user.id, discountNumber }, "handleAction [discount]: discount created");
      }
    } catch (e) {
      const message = HandleError.handlePrismaError(e).message;
      logger.error({ userId: session.user.id, discountNumber, err: e, message }, "handleAction [discount]: failed to save discount");
      return StatusAction.error(message);
    }

    revalidatePath("/admin/discount");
    redirect("/admin/discount");
  }

  return (
    <div className="mx-auto max-w-sm p-6">
      <h1 className="mb-2 text-center text-2xl font-semibold">
        Налаштування знижки
      </h1>

      <span>Знижка вкузується в %</span>
      <DiscountForm percent={discount?.percent} handleAction={handleAction} />
    </div>
  );
}
