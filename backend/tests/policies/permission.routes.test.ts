import { randomUUID } from 'node:crypto';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../src/app.js';
import prisma from '../../src/config/db.js';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

const password = 'password123';
const id = randomUUID();
const sessionId = 'a'.repeat(48);

describe('Phân quyền route — Content Creator không dùng được route của Owner', () => {
  const stamp = Date.now();
  const owner = { email: `test_perm_owner_${stamp}@marka.vn`, name: 'Owner Perm' };
  const creator = { email: `test_perm_creator_${stamp}@marka.vn`, name: 'Creator Perm' };

  let wsId = '';
  let creatorToken = '';
  const workspaceIds: string[] = [];

  beforeAll(async () => {
    const ownerRes = await request(app).post('/api/v1/auth/register').send({ ...owner, password });
    wsId = ownerRes.body.data.user.workspaces[0].id;

    const inviteRes = await request(app)
      .post(`/api/v1/workspaces/${wsId}/invites`)
      .set('Authorization', `Bearer ${ownerRes.body.data.accessToken}`)
      .send({ email: creator.email, role: 'CONTENT_CREATOR' });
    const inviteToken = inviteRes.body.data.inviteUrl.split('/invites/')[1];

    const creatorRes = await request(app).post('/api/v1/auth/register').send({ ...creator, password });
    creatorToken = creatorRes.body.data.accessToken;
    workspaceIds.push(wsId, creatorRes.body.data.user.workspaces[0].id);

    await request(app).get(`/api/v1/invites/${inviteToken}`).set('Authorization', `Bearer ${creatorToken}`);
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { id: { in: workspaceIds } } });
    await prisma.user.deleteMany({ where: { email: { in: [owner.email, creator.email] } } });
  });

  const ownerRoutes: [Method, string, object?][] = [
    ['get', '/workspaces/:ws/audit-logs'],
    ['patch', '/workspaces/:ws', { name: 'Tên mới' }],
    ['delete', '/workspaces/:ws'],
    ['patch', `/workspaces/:ws/members/${id}`, { role: 'OWNER' }],
    ['delete', `/workspaces/:ws/members/${id}`],
    ['post', '/workspaces/:ws/invites', { email: 'someone@marka.vn', role: 'CONTENT_CREATOR' }],
    ['put', '/workspaces/:ws/brand-voice', { industry: 'Thời trang', targetAudience: 'Nữ 22-30', writingStyle: 'Trẻ trung' }],
    ['get', '/channels/facebook/oauth/url?workspaceId=:ws'],
    ['get', `/channels/facebook/oauth/session/${sessionId}?workspaceId=:ws`],
    ['post', `/channels/facebook/oauth/session/${sessionId}/connect`, { accountIds: ['1'] }],
    ['delete', `/channels/${id}`],
    ['patch', `/workspaces/:ws/posts/${id}/review`, { decision: 'APPROVED' }],
    ['patch', `/workspaces/:ws/posts/${id}/assign`, { assigneeId: null }],
    ['post', '/workspaces/:ws/tasks', { title: 'Việc mới' }],
    ['patch', `/workspaces/:ws/tasks/${id}/assign`, { assigneeId: null }],
    ['patch', `/workspaces/:ws/tasks/${id}`, { title: 'Tên việc' }],
    ['delete', `/workspaces/:ws/tasks/${id}`],
  ];

  it.each(ownerRoutes)('%s %s → 403', async (method, path, body) => {
    const res = await request(app)
      [method](`/api/v1${path.replace(':ws', wsId)}`)
      .set('Authorization', `Bearer ${creatorToken}`)
      .set('x-workspace-id', wsId)
      .send(body);

    expect(res.status).toBe(403);
    expect(res.body.message).toBe('Bạn không có quyền thực hiện hành động này trong Workspace');
  });
});
