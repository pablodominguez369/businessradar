import { z } from "zod";

export const loginSchema = z.object({
  email: z.email({ error: "Introduce un email válido" }),
  password: z.string().min(1, { error: "Introduce tu contraseña" }),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const setPasswordSchema = z
  .object({
    fullName: z.string().trim().min(2, { error: "Introduce tu nombre" }).max(80),
    password: z
      .string()
      .min(10, { error: "Mínimo 10 caracteres" })
      .regex(/[A-Za-z]/, { error: "Debe incluir al menos una letra" })
      .regex(/\d/, { error: "Debe incluir al menos un número" }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });
export type SetPasswordInput = z.infer<typeof setPasswordSchema>;

export const inviteUserSchema = z.object({
  email: z.email({ error: "Introduce un email válido" }),
  fullName: z.string().trim().max(80).optional(),
  role: z.enum(["admin", "collaborator"]).default("collaborator"),
});
export type InviteUserInput = z.infer<typeof inviteUserSchema>;
