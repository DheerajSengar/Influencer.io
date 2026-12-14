import { Router } from "express";
import { TicketStatus } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { prisma } from "../config/prisma.js";

export const supportRouter = Router();

supportRouter.use(authenticate);

supportRouter.get("/notifications", async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("User profile not registered", 401);
    }

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: req.user.id },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.notification.count({
        where: { userId: req.user.id, isRead: false },
      }),
    ]);

    res.json({ notifications, unreadCount });
  } catch (error) {
    next(error);
  }
});

supportRouter.patch("/notifications/:id/read", async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("User profile not registered", 401);
    }

    const existing = await prisma.notification.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!existing) {
      throw new AppError("Notification not found", 404);
    }

    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true },
    });
    res.json({ notification: updated });
  } catch (error) {
    next(error);
  }
});

supportRouter.post("/notifications/read-all", async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("User profile not registered", 401);
    }

    await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true },
    });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

supportRouter.get("/tickets", async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("User profile not registered", 401);
    }

    const isAdmin = req.user.role === "ADMIN";
    const tickets = await prisma.supportTicket.findMany({
      where: isAdmin ? undefined : { userId: req.user.id },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ tickets });
  } catch (error) {
    next(error);
  }
});

supportRouter.post("/tickets", async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("User profile not registered", 401);
    }

    const body = z
      .object({
        subject: z.string().min(3).max(160),
        message: z.string().min(5).max(3000),
      })
      .parse(req.body);

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: req.user.id,
        subject: body.subject,
        message: body.message,
      },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    res.status(201).json({ ticket });
  } catch (error) {
    next(error);
  }
});

supportRouter.patch("/tickets/:ticketId/status", requireRole("ADMIN"), async (req, res, next) => {
  try {
    const { status } = z
      .object({
        status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]),
      })
      .parse(req.body);

    const ticketId = String(req.params.ticketId);
    const existing = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!existing) {
      throw new AppError("Support ticket not found", 404);
    }

    const updated = await prisma.supportTicket.update({
      where: { id: existing.id },
      data: { status: status as TicketStatus },
    });

    await prisma.notification.create({
      data: {
        userId: existing.userId,
        title: "Support Ticket Updated",
        body: `Your ticket "${existing.subject}" is now ${status}.`,
        type: "TICKET_UPDATE",
      },
    });

    res.json({ ticket: updated });
  } catch (error) {
    next(error);
  }
});
