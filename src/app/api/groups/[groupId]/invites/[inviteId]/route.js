import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { requireGroupMember } from '@/lib/groupAccess.js';
import { recordAuditLog } from '@/lib/audit.js';

export async function DELETE(request, context) {
  try {
    const user = await requireAuth(request);
    const { groupId, inviteId } = await context.params;
    const { group, isHost } = await requireGroupMember(groupId, user._id);

    if (!isHost) {
      return fail('Only the ride host can revoke invite links.', 403, 'FORBIDDEN');
    }

    const invite = group.inviteLinks.id(inviteId);
    if (!invite) {
      return fail('Invite link not found.', 404, 'INVITE_NOT_FOUND');
    }

    invite.revokedAt = new Date();
    await group.save();

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      action: 'INVITE_LINK_REVOKED',
      entityType: 'RideGroup',
      entityId: String(group._id),
      metadata: { inviteId },
    });

    return ok({ revoked: true });
  } catch (err) {
    return handleApiError(err);
  }
}
