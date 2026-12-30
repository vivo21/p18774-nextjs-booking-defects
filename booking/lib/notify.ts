export interface BookingCreatedMessage {
  to: string;
  tenantId: string;
  bookingId: number;
  title: string;
}

export interface SmsClient {
  sendBookingCreated(message: BookingCreatedMessage): Promise<void>;
}

/** Local console stub; the exercise deliberately contains no real SMS provider. */
export class ConsoleSmsClient implements SmsClient {
  async sendBookingCreated(message: BookingCreatedMessage): Promise<void> {
    if (process.env.BOOKING_SMS_SILENT === "1") return;
    console.log(
      `[sms-stub] tenant=${message.tenantId} booking=${message.bookingId} to=${message.to} title=${message.title}`
    );
  }
}

export const smsClient: SmsClient = new ConsoleSmsClient();
