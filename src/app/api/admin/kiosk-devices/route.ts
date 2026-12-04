import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { listKioskDevices, createKioskDevice, revokeKioskDevice, addAuditLog } from '@/lib/db';

async function requireAdmin(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  if (session.role !== 'admin') return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  return { session };
}

export async function GET(req: NextRequest) {
  const { error } = await requireAdmin(req);
  if (error) return error;
  return NextResponse.json(listKioskDevices());
}

export async function POST(req: NextRequest) {
  const { error, session } = await requireAdmin(req);
  if (error) return error;
  const { name } = await req.json();
  if (!name?.trim()) return NextResponse.json({ error: 'Give the tablet a name' }, { status: 400 });

  const { id, code } = createKioskDevice(name, session!.userId);
  addAuditLog(session!.userId, session!.name, 'kiosk_device_created', 'kiosk_device', id,
    `Created kiosk device "${name.trim()}"`);
  // The only time the code is ever returned — it is stored hashed.
  return NextResponse.json({ id, code }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const { error, session } = await requireAdmin(req);
  if (error) return error;
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  revokeKioskDevice(Number(id));
  addAuditLog(session!.userId, session!.name, 'kiosk_device_revoked', 'kiosk_device', Number(id),
    'Revoked a kiosk device — that tablet is signed out at its next request');
  return NextResponse.json({ ok: true });
}
