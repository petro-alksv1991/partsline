export class PasswordUtils {
  private static readonly lengthCharset = 12;
  private static readonly uppercaseCharset = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  private static readonly lowercaseCharset = "abcdefghijklmnopqrstuvwxyz";
  private static readonly numbersCharset = "0123456789";
  private static readonly symbolsCharset = "!@#$%^&*";

  private static readonly charset = `${PasswordUtils.uppercaseCharset}${PasswordUtils.lowercaseCharset}${PasswordUtils.numbersCharset}${PasswordUtils.symbolsCharset}`;
  
  static generatePassword() {
    let password = "";

    for (let i = 0; i < PasswordUtils.lengthCharset; i++) {
      password += PasswordUtils.charset.charAt(Math.floor(Math.random() * PasswordUtils.charset.length));
    }

    return password
  }
}
