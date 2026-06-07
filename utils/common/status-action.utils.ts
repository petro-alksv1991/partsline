export enum Status {
  ERROR = "ERROR",
  SUCCESS = "SUCCESS",
  UNAUTHORIZED = "UNAUTHORIZED",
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

  static unauthorized() {  
    return {
      status: Status.UNAUTHORIZED,
      message: 'Сесія не валідна. Потрібно авторизуватися.',
    };
  }
}
