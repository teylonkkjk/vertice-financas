import { prisma } from "@/lib/db";
import { AppError } from "@/lib/http";
import { formatCentsToBRL, percentageBps } from "@/domain/finance/money";

export async function listGoals(userId: string) {
  const goals = await prisma.goal.findMany({
    where: { userId },
    include: {
      contributions: { orderBy: { occurredAt: "asc" } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });

  const now = new Date();

  return goals.map((goal) => {
    const progressBps = percentageBps(goal.currentCents, goal.targetCents);
    const remainingCents =
      goal.targetCents > goal.currentCents ? goal.targetCents - goal.currentCents : 0n;

    // Ritmo medio mensal baseado nas contribuicoes registradas
    let estimatedMonthlyPaceCents = 0n;
    let estimatedMonthsToComplete: number | null = null;

    if (goal.contributions.length > 0 && remainingCents > 0n) {
      const totalContributed = goal.contributions.reduce((s, c) => s + c.amountCents, 0n);
      const firstDate = goal.contributions[0].occurredAt;
      const elapsedDays = Math.max(
        1,
        Math.floor((now.getTime() - firstDate.getTime()) / (1000 * 60 * 60 * 24))
      );
      const elapsedMonths = BigInt(Math.max(1, Math.ceil(elapsedDays / 30)));
      estimatedMonthlyPaceCents = totalContributed / elapsedMonths;

      if (estimatedMonthlyPaceCents > 0n) {
        estimatedMonthsToComplete = Number(
          (remainingCents + estimatedMonthlyPaceCents - 1n) / estimatedMonthlyPaceCents
        );
      }
    }

    return {
      ...goal,
      progressPercent: Math.min(100, Math.floor(progressBps / 100)),
      remainingCents,
      estimatedMonthlyPaceCents,
      estimatedMonthsToComplete,
    };
  });
}

export async function createGoal(
  userId: string,
  input: {
    name: string;
    description?: string | null;
    category: string;
    targetCents: bigint;
    currentCents: bigint;
    deadline?: Date | null;
  }
) {
  const status = input.currentCents >= input.targetCents ? "COMPLETED" : "ACTIVE";
  return prisma.$transaction(async (tx) => {
    const goal = await tx.goal.create({
      data: {
        userId,
        name: input.name,
        description: input.description ?? null,
        category: input.category,
        targetCents: input.targetCents,
        currentCents: input.currentCents,
        deadline: input.deadline ?? null,
        status,
      },
    });

    if (input.currentCents > 0n) {
      await tx.goalContribution.create({
        data: {
          goalId: goal.id,
          amountCents: input.currentCents,
          notes: "Saldo inicial da meta",
        },
      });
    }

    return goal;
  });
}

export async function updateGoal(
  userId: string,
  goalId: string,
  input: {
    name?: string;
    description?: string | null;
    category?: string;
    targetCents?: bigint;
    deadline?: Date | null;
    status?: "ACTIVE" | "PAUSED" | "COMPLETED";
  }
) {
  const existing = await prisma.goal.findFirst({ where: { id: goalId, userId } });
  if (!existing) {
    throw new AppError("Meta financeira nao encontrada.", 404, "NOT_FOUND");
  }
  return prisma.goal.update({
    where: { id: existing.id },
    data: input,
  });
}

export async function addGoalContribution(
  userId: string,
  goalId: string,
  input: { amountCents: bigint; occurredAt: Date; notes?: string | null }
) {
  return prisma.$transaction(async (tx) => {
    const goal = await tx.goal.findFirst({ where: { id: goalId, userId } });
    if (!goal) {
      throw new AppError("Meta financeira nao encontrada.", 404, "NOT_FOUND");
    }

    const contribution = await tx.goalContribution.create({
      data: {
        goalId: goal.id,
        amountCents: input.amountCents,
        occurredAt: input.occurredAt,
        notes: input.notes ?? null,
      },
    });

    const nextCurrent = goal.currentCents + input.amountCents;
    const reachedNow =
      goal.currentCents < goal.targetCents && nextCurrent >= goal.targetCents;

    const updated = await tx.goal.update({
      where: { id: goal.id },
      data: {
        currentCents: nextCurrent,
        status: nextCurrent >= goal.targetCents ? "COMPLETED" : goal.status,
      },
    });

    if (reachedNow) {
      await tx.notification.create({
        data: {
          userId,
          type: "GOAL_REACHED",
          title: `Meta atingida: ${goal.name}`,
          message: `Parabens! Voce alcancou ${formatCentsToBRL(nextCurrent)} de ${formatCentsToBRL(goal.targetCents)}.`,
          entityType: "Goal",
          entityId: goal.id,
        },
      });
    }

    return { goal: updated, contribution };
  });
}

export async function deleteGoal(userId: string, goalId: string) {
  const existing = await prisma.goal.findFirst({ where: { id: goalId, userId } });
  if (!existing) {
    throw new AppError("Meta financeira nao encontrada.", 404, "NOT_FOUND");
  }
  await prisma.goal.delete({ where: { id: existing.id } });
  return { deletedId: existing.id };
}