import { MessageType } from "./message-type.enum";

export default function Message({
  message,
  severity = MessageType.SUCCESS,
}: {
  message: string;
  severity?: MessageType;
}) {
  if (severity === MessageType.ERROR) {
    return (
      <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        {message}
      </div>
    );
  }

  if (severity === MessageType.SUCCESS) {
    return (
      <div className="mb-4 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700">
        {message}
      </div>
    );
  }
}
