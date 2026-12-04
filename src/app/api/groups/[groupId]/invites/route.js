import { ok, created, fail, handleApiError } from '@/lib/apiResponse.js';
import { createVerificationToken, requireAuth } from '@/lib/auth.js';
import { requireGroupMember } from '@/lib/groupAccess.js';
import { recordAuditLog } from '@/lib/audit.js';
import { createInviteSchema } from '@/lib/validators/booking.js';

export async function GET(request, context) {
  try {
    const user = await requireAuth(request);
    const { groupId } = await context.params;
    const { group, isHost } = await requireGroupMember(groupId, user._id);

    if (!isHost) {
      return fail('Only the host can view group invite tokens.', 403, 'FORBIDDEN');
    }

    const invites = (group.inviteLinks || []).map((inv) => ({
      id: String(inv._id),
      label: inv.label,
      expiresAt: inv.expiresAt,
      revokedAt: inv.revokedAt,
      requireApproval: inv.requireApproval,
      maxUses: inv.maxUses,
      usesCount: inv.usesCount,
      isActive: !inv.revokedAt && inv.expiresAt > new Date() && inv.usesCount < inv.maxUses,
    }));

    return ok({ invites });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request, context) {
  try {
    const user = await requireAuth(request);
    const { groupId } = await context.params;
    const { group, isHost } = await requireGroupMember(groupId, user._id);

    if (!isHost) {
      return fail('Only the ride host can generate invite links.', 403, 'FORBIDDEN');
    }

    const body = await request.json();
    const input = createInviteSchema.parse(body);

    const { token, tokenHash } = createVerificationToken(20);
    const expiresAt = new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000);

    group.inviteLinks.push({
      tokenHash,
      label: input.label,
      createdBy: user._id,
      expiresAt,
      requireApproval: input.requireApproval,
      maxUses: input.maxUses,
      usesCount: 0,
    });
    await group.save();

    const createdInvite = group.inviteLinks[group.inviteLinks.length - 1];
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      action: 'INVITE_LINK_CREATED',
      entityType: 'RideGroup',
      entityId: String(group._id),
      metadata: { expiresAt, maxUses: input.maxUses, requireApproval: input.requireApproval },
    });

    return created({
      invite: {
        id: String(createdInvite._id),
        label: createdInvite.label,
        expiresAt: createdInvite.expiresAt,
        maxUses: createdInvite.maxUses,
        requireApproval: createdInvite.requireApproval,
        inviteUrl: `${appUrl}/invites/${token}`,
        token,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
