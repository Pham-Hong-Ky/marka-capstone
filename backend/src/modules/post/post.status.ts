import type { PostStatus, PublishStatus } from '@prisma/client';
import prisma from '../../config/db.js';

type PostTransaction = Pick<typeof prisma, 'post' | 'scheduledPost'>;

export const PUBLISHABLE_POST_STATUSES: PostStatus[] = ['APPROVED', 'FAILED', 'PUBLISHED'];

export const ALLOWED_TRANSITIONS: Record<PostStatus, PostStatus[]> = {
  DRAFT: ['PENDING'],
  PENDING: ['APPROVED', 'REJECTED'],
  REJECTED: ['PENDING'],
  APPROVED: ['SCHEDULED'],
  SCHEDULED: [],
  PUBLISHED: ['SCHEDULED'],
  FAILED: ['SCHEDULED'],
  ARCHIVED: [],
};

export const canTransition = (from: PostStatus, to: PostStatus): boolean =>
  ALLOWED_TRANSITIONS[from].includes(to);

const computeStatusFromSchedules = (statuses: PublishStatus[]): PostStatus | null => {
  if (statuses.length === 0) return null;
  if (statuses.some((status) => status === 'SCHEDULED' || status === 'PROCESSING')) {
    return 'SCHEDULED';
  }
  if (statuses.some((status) => status === 'PUBLISHED')) return 'PUBLISHED';
  if (statuses.some((status) => status === 'FAILED')) return 'FAILED';
  return 'APPROVED';
};

/** Tính lại trạng thái bài từ các lịch còn lại; trả null nếu không cần đổi. */
export const computePostStatus = (
  statuses: PublishStatus[],
  currentStatus: PostStatus
): PostStatus | null => {
  const next = computeStatusFromSchedules(statuses);
  if (next) return next;

  // Không còn lịch (kênh bị ngắt): bài đang chờ/failed quay về APPROVED.
  return currentStatus === 'SCHEDULED' || currentStatus === 'FAILED' ? 'APPROVED' : null;
};

export const recomputePostStatuses = async (tx: PostTransaction, postIds: string[]) => {
  const ids = [...new Set(postIds)];
  if (ids.length === 0) return;

  const schedules = await tx.scheduledPost.findMany({
    where: { postId: { in: ids } },
    select: { postId: true, status: true },
  });
  const posts = await tx.post.findMany({ where: { id: { in: ids } }, select: { id: true, status: true } });

  const statusesByPost = new Map<string, PublishStatus[]>();
  for (const { postId, status } of schedules) {
    statusesByPost.set(postId, [...(statusesByPost.get(postId) ?? []), status]);
  }

  const idsByNextStatus = new Map<PostStatus, string[]>();
  for (const post of posts) {
    const nextStatus = computePostStatus(statusesByPost.get(post.id) ?? [], post.status);
    if (!nextStatus) continue;
    idsByNextStatus.set(nextStatus, [...(idsByNextStatus.get(nextStatus) ?? []), post.id]);
  }

  for (const [status, postIdsToUpdate] of idsByNextStatus) {
    await tx.post.updateMany({
      where: { id: { in: postIdsToUpdate }, status: { not: status } },
      data: { status },
    });
  }
};

export const recomputePostStatus = (tx: PostTransaction, postId: string) =>
  recomputePostStatuses(tx, [postId]);

export default {
  ALLOWED_TRANSITIONS,
  canTransition,
  computePostStatus,
  recomputePostStatus,
  recomputePostStatuses,
};
