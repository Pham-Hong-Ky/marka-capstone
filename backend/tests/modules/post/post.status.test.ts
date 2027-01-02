import { describe, expect, it, vi } from 'vitest';
import type { PostStatus, PublishStatus } from '@prisma/client';
import { recomputePostStatuses } from '../../../src/modules/post/post.status.js';

interface FakePost {
  id: string;
  status: PostStatus;
}
interface FakeSchedule {
  postId: string;
  status: PublishStatus;
}

const createFakeTx = (posts: FakePost[], schedules: FakeSchedule[]) => ({
  scheduledPost: {
    findMany: vi.fn(async ({ where }: { where: { postId: { in: string[] } } }) =>
      schedules.filter((schedule) => where.postId.in.includes(schedule.postId))
    ),
  },
  post: {
    findMany: vi.fn(async ({ where }: { where: { id: { in: string[] } } }) =>
      posts.filter((post) => where.id.in.includes(post.id))
    ),
    updateMany: vi.fn(async () => ({ count: 0 })),
  },
});

const buildCase = (size: number) => {
  const posts: FakePost[] = Array.from({ length: size }, (_, index) => ({
    id: `post-${index}`,
    status: 'SCHEDULED',
  }));
  const schedules: FakeSchedule[] = posts.map((post, index) => ({
    postId: post.id,
    status: index % 2 === 0 ? 'FAILED' : 'PUBLISHED',
  }));
  return createFakeTx(posts, schedules);
};

const countCalls = (tx: ReturnType<typeof createFakeTx>) =>
  tx.scheduledPost.findMany.mock.calls.length +
  tx.post.findMany.mock.calls.length +
  tx.post.updateMany.mock.calls.length;

describe('recomputePostStatuses — không phát sinh N+1', () => {
  it('Số truy vấn không tăng theo số bài viết', async () => {
    const small = buildCase(2);
    const large = buildCase(50);

    await recomputePostStatuses(small as never, [...Array(2).keys()].map((i) => `post-${i}`));
    await recomputePostStatuses(large as never, [...Array(50).keys()].map((i) => `post-${i}`));

    expect(countCalls(large)).toBe(countCalls(small));
  });

  it('Gom các bài cùng trạng thái mới vào một lần cập nhật', async () => {
    const tx = buildCase(4);

    await recomputePostStatuses(tx as never, ['post-0', 'post-1', 'post-2', 'post-3']);

    const updates = tx.post.updateMany.mock.calls as unknown as [
      { where: { id: { in: string[] } }; data: { status: PostStatus } },
    ][];
    const byStatus = Object.fromEntries(
      updates.map(([arg]) => [arg.data.status, [...arg.where.id.in].sort()])
    );
    expect(byStatus).toEqual({
      FAILED: ['post-0', 'post-2'],
      PUBLISHED: ['post-1', 'post-3'],
    });
  });

  it('Không làm gì khi danh sách bài rỗng', async () => {
    const tx = buildCase(0);

    await recomputePostStatuses(tx as never, []);

    expect(countCalls(tx)).toBe(0);
  });

  it('Bài không còn lịch và đang SCHEDULED quay về APPROVED', async () => {
    const tx = createFakeTx([{ id: 'p1', status: 'SCHEDULED' }], []);

    await recomputePostStatuses(tx as never, ['p1']);

    expect(tx.post.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['p1'] }, status: { not: 'APPROVED' } },
      data: { status: 'APPROVED' },
    });
  });
});
