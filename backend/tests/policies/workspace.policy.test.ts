import { describe, it, expect } from 'vitest';
import {
  ROLE_PERMISSIONS,
  authorize,
  hasPermission,
  type Permission,
} from '../../src/policies/workspace.policy.js';
import { ForbiddenError } from '../../src/utils/errors/index.js';

const owner = { userId: 'owner', role: 'OWNER' as const };
const author = { userId: 'author', role: 'CONTENT_CREATOR' as const };
const other = { userId: 'other', role: 'CONTENT_CREATOR' as const };

describe('hasPermission', () => {
  it.each(Object.keys(ROLE_PERMISSIONS) as Permission[])('%s: chỉ Owner có quyền', (permission) => {
    expect(hasPermission('OWNER', permission)).toBe(true);
    expect(hasPermission('CONTENT_CREATOR', permission)).toBe(false);
  });
});

describe('authorize', () => {
  const post = { createdById: 'author' };

  it('post:modify cho Owner và tác giả, chặn người khác', () => {
    expect(() => authorize('post:modify', { ...owner, ...post })).not.toThrow();
    expect(() => authorize('post:modify', { ...author, ...post })).not.toThrow();
    expect(() => authorize('post:modify', { ...other, ...post })).toThrow(ForbiddenError);
  });

  it('post:edit mở bản nháp cho mọi thành viên, bài bị từ chối chỉ Owner và tác giả', () => {
    expect(() => authorize('post:edit', { ...other, ...post, status: 'DRAFT' })).not.toThrow();
    expect(() => authorize('post:edit', { ...author, ...post, status: 'REJECTED' })).not.toThrow();
    expect(() => authorize('post:edit', { ...other, ...post, status: 'REJECTED' })).toThrow(ForbiddenError);
  });

  it.each(['post:updateTaskStatus', 'task:updateStatus', 'task:linkPost'] as const)(
    '%s cho Owner và người được giao',
    (action) => {
      expect(() => authorize(action, { ...owner, assigneeId: 'author' })).not.toThrow();
      expect(() => authorize(action, { ...author, assigneeId: 'author' })).not.toThrow();
      expect(() => authorize(action, { ...other, assigneeId: 'author' })).toThrow(ForbiddenError);
      expect(() => authorize(action, { ...other, assigneeId: null })).toThrow(ForbiddenError);
    }
  );

  it('order:cancel chỉ người tạo đơn, Owner khác cũng bị chặn', () => {
    expect(() => authorize('order:cancel', { userId: 'author', createdById: 'author' })).not.toThrow();
    expect(() => authorize('order:cancel', { userId: 'owner', createdById: 'author' })).toThrow(
      'Chỉ người tạo đơn mới được huỷ đơn'
    );
  });
});
