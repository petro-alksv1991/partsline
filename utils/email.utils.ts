import { Resend } from "resend";
const resend = new Resend(process.env.EMAIL_SERVER_PASSWORD);

export const runtime = "nodejs";

export class EmailUtils {
  static async sendVerifyEmail(email: string, token: string) {
    const verifyUrl = `${process.env.NEXTAUTH_URL}/verify?token=${token}`;

    const sending = await resend.emails.send({
      from: `partsline <${process.env.EMAIL_FROM}>`,
      to: email,
      subject: "Confirmation par e-mail",
      html: `
            <!DOCTYPE html>
            <html lang="fr">
                <body style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
                    <h2 style="color: #333;">Confirmez votre adresse e-mail</h2>
                    <p>Suivez le lien pour vérifier votre compte:</p>
                    <p>
                        <a href="${verifyUrl}" style="color:#4f46e5;">
                        ${verifyUrl}
                        </a>
                    </p>
                </body>
            </html>
            `,
    });

    return sending;
  }

  static async sendRestPasswordRequest(email: string, token: string) {
    const resetUrl = `${process.env.NEXTAUTH_URL}/reset-password?token=${token}`;
    return await resend.emails.send({
      from: `partsline <${process.env.EMAIL_FROM}>`,
      to: email,
      subject: "Réinitialisation du mot de passe",
      html: `
             <!DOCTYPE html>
            <html lang="fr">
                <body style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
                    <h2 style="color: #333;">Réinitialisation du mot de passe</h2>
                    <p>Suivez le lien pour modifier votre mot de passe:</p>
                    <p>
                        <a href="${resetUrl}" style="color:#4f46e5;">
                        ${resetUrl}
                        </a>

                    </p>
                </body>
            </html>
            `,
    });
  }
}
