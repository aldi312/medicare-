import type { Response } from "express";

export const NEW_PASSWORD_ERROR = "Password minimal 8 karakter.";

export function rejectInvalidNewPassword(value: unknown, res: Response): boolean {
  const password = typeof value === "string" ? value.trim() : "";
  if (password.length >= 8) return false;

  res.status(400).json({ error: NEW_PASSWORD_ERROR });
  return true;
}
