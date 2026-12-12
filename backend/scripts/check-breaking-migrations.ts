import { readFileSync } from 'node:fs';
import { ALLOW_MARKER, findBreakingStatements } from './migration-guard.js';

const files = process.argv.slice(2);
let hasViolation = false;

for (const file of files) {
  const found = findBreakingStatements(readFileSync(file, 'utf8'));
  if (found.length === 0) continue;

  hasViolation = true;
  console.error(`❌ ${file}: có thao tác phá vỡ tương thích ngược (${found.join(', ')})`);
}

if (hasViolation) {
  console.error(
    `\nBản cũ đang chạy trên production sẽ lỗi nếu migration này áp trước khi bản mới lên. ` +
      `Hãy chia theo expand/contract (thêm cột mới → deploy → xoá cột cũ ở lần sau). ` +
      `Nếu đã chắc chắn an toàn, thêm dòng "${ALLOW_MARKER}" vào file migration.`
  );
  process.exit(1);
}

console.log(`✅ Không có migration phá vỡ tương thích ngược (${files.length} file đã kiểm tra)`);
