import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AdminRole, PrismaClient } from '@ppv/database';
import { generateRandomToken, sha256Hex } from './security.js';

export const ANON_COOKIE_NAME = 'ppv_anon_sid';
export const ADMIN_COOKIE_NAME = 'ppv_admin_sid';
export const CREATOR_COOKIE_NAME = 'ppv_creator_sid';

export function isCookieSecure(): boolean {
  return process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production';
}

export async function getOrCreateAnonymousSession(
  req: FastifyRequest,
  reply: FastifyReply,
  prisma: PrismaClient
): Promise<{ id: string; rawToken: string }> {
  const existingToken = req.cookies[ANON_COOKIE_NAME];
  if (existingToken && existingToken.length >= 32) {
    const tokenHash = sha256Hex(existingToken);
    const existing = await prisma.anonymousSession.findUnique({
      where: { sessionTokenHash: tokenHash },
      select: { id: true },
    });
    if (existing) {
      await prisma.anonymousSession.update({
        where: { id: existing.id },
        data: { lastSeenAt: new Date() },
      });
      return { id: existing.id, rawToken: existingToken };
    }
  }

  const rawToken = generateRandomToken(32);
  const tokenHash = sha256Hex(rawToken);
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  const created = await prisma.anonymousSession.create({
    data: {
      sessionTokenHash: tokenHash,
      userAgentHash: ua ? sha256Hex(ua) : null,
    },
    select: { id: true },
  });

  reply.setCookie(ANON_COOKIE_NAME, rawToken, {
    path: '/',
    httpOnly: true,
    secure: isCookieSecure(),
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365 * 2, // 2 years
  });

  return { id: created.id, rawToken };
}

export async function getAnonymousSessionIdIfPresent(
  req: FastifyRequest,
  prisma: PrismaClient
): Promise<string | null> {
  const token = req.cookies[ANON_COOKIE_NAME];
  if (!token || token.length < 32) return null;
  const session = await prisma.anonymousSession.findUnique({
    where: { sessionTokenHash: sha256Hex(token) },
    select: { id: true },
  });
  return session?.id ?? null;
}

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  sessionId: string;
}

export async function requireAdmin(
  req: FastifyRequest,
  reply: FastifyReply,
  prisma: PrismaClient,
  allowedRoles?: AdminRole[]
): Promise<AuthenticatedAdmin | null> {
  const token = req.cookies[ADMIN_COOKIE_NAME];
  if (!token || token.length < 32) {
    reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Admin authentication required' } });
    return null;
  }

  const session = await prisma.adminSession.findUnique({
    where: { tokenHash: sha256Hex(token) },
    include: { admin: true },
  });

  if (!session || session.expiresAt < new Date() || !session.admin.isActive) {
    reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired admin session' } });
    return null;
  }

  if (allowedRoles && !allowedRoles.includes(session.admin.role)) {
    reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } });
    return null;
  }

  return {
    id: session.admin.id,
    email: session.admin.email,
    name: session.admin.name,
    role: session.admin.role,
    sessionId: session.id,
  };
}

export interface AuthenticatedCreator {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  sessionId: string;
}

export async function requireCreator(
  req: FastifyRequest,
  reply: FastifyReply,
  prisma: PrismaClient
): Promise<AuthenticatedCreator | null> {
  const token = req.cookies[CREATOR_COOKIE_NAME];
  if (!token || token.length < 32) {
    reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Creator authentication required' } });
    return null;
  }

  const session = await prisma.creatorSession.findUnique({
    where: { tokenHash: sha256Hex(token) },
    include: { creator: true },
  });

  if (!session || session.expiresAt < new Date() || !session.creator.isActive) {
    reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired creator session' } });
    return null;
  }

  return {
    id: session.creator.id,
    email: session.creator.email,
    name: session.creator.name,
    phone: session.creator.phone,
    sessionId: session.id,
  };
}

