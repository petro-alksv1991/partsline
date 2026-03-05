export enum Status {
  ERROR = "ERROR",
  SUCCESS = "SUCCESS",
}

export class StatusAction {
  static success(message: string, data?: any) {
    return {
      status: Status.SUCCESS,
      message: message,
      data: data
    };
  }

  static error(message: string) {
    return {
      status: Status.ERROR,
      message: message,
    };
  }
}
