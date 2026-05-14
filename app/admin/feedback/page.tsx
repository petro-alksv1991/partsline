import { Feedback } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DateTimeUtils } from "@/utils/common/date-time.utils";

export default async function FeedbackPage() {
  const feedbacks: Feedback[] = await prisma.feedback.findMany();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Залишені повідомлення</h1>

      {(!feedbacks || feedbacks.length === 0) && (
        <div className="text-gray-500">Поки що немає замовлень.</div>
      )}
      <div className="space-y-4">
        {feedbacks?.map((item) => (
          <div key={item.id} className="rounded-lg border">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-gray-50 px-4 py-2">
              <div className="flex items-center gap-3">
                <span className="font-medium">#{item.id}</span>
                <span className="text-sm text-gray-600">
                  {DateTimeUtils.formatDate(item.createdAt)}
                </span>
              </div>
              <div className="text-sm  text-gray-700">
                {item.name}
                {item.phone ? ` • ${item.phone}` : ""}
                {item.email ? ` • ${item.email}` : ""}
              </div>
            </div>
             <div className="p-4">
                  <span className="font-medium pr-4">Повідомлення:</span>   
                  <span className="font-normal">{item.message}</span>
             </div>


          </div>
        ))}
      </div>
    </div>
  );
}
