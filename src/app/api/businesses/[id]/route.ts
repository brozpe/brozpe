import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { recordAuditLog } from '@/lib/security';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== 'SUPERADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  const { isActive } = await req.json();

  if (typeof isActive !== 'boolean') {
    return NextResponse.json({ error: 'isActive boolean required' }, { status: 400 });
  }

  const business = await prisma.business.update({
    where: { id },
    data: { isActive },
    select: { id: true, name: true, isActive: true },
  });

  await recordAuditLog({
    businessId: business.id,
    action: isActive ? 'BUSINESS_ACTIVATED' : 'BUSINESS_STOPPED',
    actor: session.email,
  });

  return NextResponse.json({ business });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== 'SUPERADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;

  const business = await prisma.business.delete({
    where: { id },
    select: { id: true, name: true },
  });

  await recordAuditLog({
    action: 'BUSINESS_DELETED',
    actor: session.email,
    details: { businessId: business.id, name: business.name },
  });

  return NextResponse.json({ deleted: true, id: business.id });
}
