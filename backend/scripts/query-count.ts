import request from 'supertest';
import app from '../src/app.js';
import { onQuery } from '../src/config/db.js';

const EMAIL = 'loadtest-user-00001@loadtest.local';
const PASSWORD = 'LoadTest@123';

let counter = 0;
const verbose = process.env.QUERY_VERBOSE;
let currentProbe = '';
onQuery((event) => {
  counter += 1;
  if (verbose && currentProbe.includes(verbose)) console.log(`  [${currentProbe}] ${event.query.slice(0, 160)}`);
});

interface Probe {
  name: string;
  path: (workspaceId: string) => string;
}

const PROBES: Probe[] = [
  { name: 'posts list limit=5', path: (w) => `/workspaces/${w}/posts?page=1&limit=5` },
  { name: 'posts list limit=50', path: (w) => `/workspaces/${w}/posts?page=1&limit=50` },
  { name: 'tasks board', path: (w) => `/workspaces/${w}/tasks/board` },
  { name: 'members', path: (w) => `/workspaces/${w}/members` },
  { name: 'schedules limit=5', path: (w) => `/workspaces/${w}/schedules?page=1&limit=5` },
  { name: 'schedules limit=50', path: (w) => `/workspaces/${w}/schedules?page=1&limit=50` },
  { name: 'analytics overview', path: (w) => `/workspaces/${w}/analytics/overview?range=7d` },
  { name: 'analytics posts limit=5', path: (w) => `/workspaces/${w}/analytics/posts?range=30d&limit=5` },
  { name: 'analytics posts limit=50', path: (w) => `/workspaces/${w}/analytics/posts?range=30d&limit=50` },
  { name: 'notifications unread', path: (w) => `/users/me/notifications/unread-count?workspaceId=${w}` },
  { name: 'notifications list', path: (w) => `/users/me/notifications?workspaceId=${w}` },
  { name: 'workspace logs', path: (w) => `/workspaces/${w}/logs` },
  { name: 'channels', path: (w) => `/workspaces/${w}/channels` },
  { name: 'billing', path: (w) => `/workspaces/${w}/billing` },
];

const api = (path: string) => `/api/v1${path}`;

const main = async () => {
  const login = await request(app).post(api('/auth/login')).send({ email: EMAIL, password: PASSWORD });
  const token = login.body.data?.accessToken as string | undefined;
  if (!token) throw new Error(`Đăng nhập thất bại: ${login.status}`);

  const auth = { Authorization: `Bearer ${token}` };
  const workspaces = await request(app).get(api('/workspaces')).set(auth);
  const workspaceId = workspaces.body.data?.workspaces?.[0]?.id as string;

  const firstPost = await request(app)
    .get(api(`/workspaces/${workspaceId}/posts?page=1&limit=1`))
    .set(auth)
    .set('x-workspace-id', workspaceId);
  const postId = firstPost.body.data?.posts?.[0]?.id as string | undefined;
  const probes = postId
    ? [...PROBES, { name: 'post detail', path: (w: string) => `/workspaces/${w}/posts/${postId}` }]
    : PROBES;

  const rows: { name: string; status: number; queries: number }[] = [];
  for (const probe of probes) {
    counter = 0;
    currentProbe = probe.name;
    const res = await request(app)
      .get(api(probe.path(workspaceId)))
      .set(auth)
      .set('x-workspace-id', workspaceId);
    rows.push({ name: probe.name, status: res.status, queries: counter });
  }
  console.table(rows);
  process.exit(0);
};

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
