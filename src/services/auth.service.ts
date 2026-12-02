import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { AppError } from "@/lib/http";

const DEFAULT_CATEGORIES = [
  { name: "Salario", type: "INCOME", color: "#059669", icon: "briefcase" },
  { name: "Freelance", type: "INCOME", color: "#10B981", icon: "laptop" },
  { name: "Rendimentos", type: "INCOME", color: "#0D9488", icon: "trending-up" },
  { name: "Outras Receitas", type: "INCOME", color: "#14B8A6", icon: "plus-circle" },
  { name: "Alimentacao", type: "EXPENSE", color: "#EA580C", icon: "utensils" },
  { name: "Moradia", type: "EXPENSE", color: "#2563EB", icon: "home" },
  { name: "Transporte", type: "EXPENSE", color: "#7C3AED", icon: "car" },
  { name: "Saude", type: "EXPENSE", color: "#DC2626", icon: "heart-pulse" },
  { name: "Educacao", type: "EXPENSE", color: "#0284C7", icon: "graduation-cap" },
  { name: "Lazer", type: "EXPENSE", color: "#DB2777", icon: "gamepad-2" },
  { name: "Assinaturas", type: "EXPENSE", color: "#4F46E5", icon: "repeat" },
  { name: "Compras", type: "EXPENSE", color: "#D97706", icon: "shopping-bag" },
  { name: "Viagens", type: "EXPENSE", color: "#0891B2", icon: "plane" },
  { name: "Outras Despesas", type: "EXPENSE", color: "#64748B", icon: "tag" },
] as const;

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  ipAddress?: string;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError("Ja existe uma conta cadastrada com este e-mail.", 409, "EMAIL_IN_USE");
  }

  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.name.trim(),
        email,
        passwordHash,
      },
      select: {
        id: true,
        name: true,
        email: true,
        currency: true,
        timezone: true,
        theme: true,
        createdAt: true,
      },
    });

    await tx.category.createMany({
      data: DEFAULT_CATEGORIES.map((cat) => ({
        userId: user.id,
        name: cat.name,
        type: cat.type,
        color: cat.color,
        icon: cat.icon,
        isSystem: true,
      })),
    });

    await tx.auditLog.create({
      data: {
        userId: user.id,
        action: "USER_REGISTERED",
        entityType: "User",
        entityId: user.id,
        ipAddress: input.ipAddress,
      },
    });

    return user;
  });
}

export async function authenticateUser(input: {
  email: string;
  password: string;
  ipAddress?: string;
}) {
  const email = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || user.deletedAt) {
    throw new AppError("E-mail ou senha invalidos.", 401, "INVALID_CREDENTIALS");
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError("E-mail ou senha invalidos.", 401, "INVALID_CREDENTIALS");
  }

  await prisma.auditLog.create({
    data: {
      userId: user.id,
      action: "USER_LOGIN",
      entityType: "User",
      entityId: user.id,
      ipAddress: input.ipAddress,
    },
  });

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    currency: user.currency,
    timezone: user.timezone,
    theme: user.theme,
  };
}