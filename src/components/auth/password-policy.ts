export const NEW_PASSWORD_ERROR = "Password minimal 8 karakter.";

export function isNewPasswordValid(password: string): boolean {
  return password.trim().length >= 8;
}
