import type { PostStatus, WorkspaceRole } from '@prisma/client';
import { ForbiddenError } from '../utils/errors/index.js';

type AllowedRoles = readonly [WorkspaceRole, ...WorkspaceRole[]];

const OWNER_ONLY = ['OWNER'] as const;

// Quyền chỉ phụ thuộc vai trò (RBAC). Route nào chỉ cần "là thành viên" thì không khai ở đây.
export const ROLE_PERMISSIONS = {
  'workspace:update': OWNER_ONLY,
  'workspace:delete': OWNER_ONLY,
  'auditLog:view': OWNER_ONLY,
  'member:invite': OWNER_ONLY,
  'member:changeRole': OWNER_ONLY,
  'member:remove': OWNER_ONLY,
  'brandVoice:update': OWNER_ONLY,
  'channel:connect': OWNER_ONLY,
  'channel:disconnect': OWNER_ONLY,
  'post:review': OWNER_ONLY,
  'post:assign': OWNER_ONLY,
  'post:deleteAnyStatus': OWNER_ONLY,
  'task:create': OWNER_ONLY,
  'task:assign': OWNER_ONLY,
  'task:update': OWNER_ONLY,
  'task:delete': OWNER_ONLY,
  'task:viewAll': OWNER_ONLY,
} satisfies Record<string, AllowedRoles>;

export type Permission = keyof typeof ROLE_PERMISSIONS;

export const hasPermission = (role: WorkspaceRole, permission: Permission) => {
  const allowed: readonly WorkspaceRole[] = ROLE_PERMISSIONS[permission];
  return allowed.includes(role);
};

type Actor = { userId: string; role: WorkspaceRole };
type Authored = { createdById: string | null };
type Assigned = { assigneeId: string | null | undefined };

type PolicyContext = {
  'post:modify': Actor & Authored;
  'post:edit': Actor & Authored & { status: PostStatus };
  'post:updateTaskStatus': Actor & Assigned;
  'task:updateStatus': Actor & Assigned;
  'task:linkPost': Actor & Assigned;
  'order:cancel': { userId: string } & Authored;
};

export type ResourceAction = keyof PolicyContext;

type Policy<A extends ResourceAction> = {
  allows: (context: PolicyContext[A]) => boolean;
  message: string;
};

const isOwnerOrAuthor = ({ role, userId, createdById }: Actor & Authored) =>
  role === 'OWNER' || createdById === userId;

const isOwnerOrAssignee = ({ role, userId, assigneeId }: Actor & Assigned) =>
  role === 'OWNER' || assigneeId === userId;

// Quyền phụ thuộc thuộc tính tài nguyên (ABAC) và quan hệ với người dùng (ReBAC).
export const RESOURCE_POLICIES: { [A in ResourceAction]: Policy<A> } = {
  'post:modify': {
    allows: isOwnerOrAuthor,
    message: 'Bạn không có quyền thay đổi bài viết này',
  },
  // Bản nháp mở cho mọi thành viên để cộng tác.
  'post:edit': {
    allows: (context) => context.status === 'DRAFT' || isOwnerOrAuthor(context),
    message: 'Bạn không có quyền thay đổi bài viết này',
  },
  'post:updateTaskStatus': {
    allows: isOwnerOrAssignee,
    message: 'Chỉ người nhận việc hoặc chủ workspace được cập nhật trạng thái công việc',
  },
  'task:updateStatus': {
    allows: isOwnerOrAssignee,
    message: 'Bạn không có quyền cập nhật công việc này',
  },
  'task:linkPost': {
    allows: isOwnerOrAssignee,
    message: 'Bạn không có quyền thao tác trên công việc này',
  },
  // Kể cả Owner cũng không huỷ được đơn do người khác tạo.
  'order:cancel': {
    allows: ({ userId, createdById }) => createdById === userId,
    message: 'Chỉ người tạo đơn mới được huỷ đơn',
  },
};

export const authorize = <A extends ResourceAction>(action: A, context: PolicyContext[A]) => {
  const policy: Policy<A> = RESOURCE_POLICIES[action];
  if (!policy.allows(context)) {
    throw new ForbiddenError(policy.message);
  }
};
