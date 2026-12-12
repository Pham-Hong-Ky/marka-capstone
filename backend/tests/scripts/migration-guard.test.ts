import { describe, expect, it } from 'vitest';
import { findBreakingStatements } from '../../scripts/migration-guard.js';

describe('migration-guard — phát hiện migration phá vỡ tương thích ngược', () => {
  it('Cho phép migration chỉ thêm cột/bảng/index', () => {
    const sql = `
      ALTER TABLE "Post" ADD COLUMN "title" TEXT;
      CREATE TABLE "Tag" ("id" TEXT NOT NULL);
      CREATE INDEX "Post_title_idx" ON "Post"("title");
    `;

    expect(findBreakingStatements(sql)).toEqual([]);
  });

  it('Báo lỗi khi xoá cột', () => {
    expect(findBreakingStatements('ALTER TABLE "Task" DROP COLUMN "priority";')).toEqual([
      'DROP COLUMN',
    ]);
  });

  it('Báo lỗi khi xoá bảng', () => {
    expect(findBreakingStatements('drop table "Task";')).toEqual(['DROP TABLE']);
  });

  it('Báo lỗi khi đổi tên cột hoặc bảng', () => {
    expect(findBreakingStatements('ALTER TABLE "Post" RENAME COLUMN "a" TO "b";')).toEqual([
      'RENAME',
    ]);
    expect(findBreakingStatements('ALTER TABLE "Post" RENAME TO "Article";')).toEqual(['RENAME']);
  });

  it('Báo đủ các loại thao tác trong cùng một file', () => {
    const sql = 'ALTER TABLE "A" DROP COLUMN "x";\nDROP TABLE "B";';

    expect(findBreakingStatements(sql)).toEqual(['DROP TABLE', 'DROP COLUMN']);
  });

  it('Bỏ qua từ khoá nằm trong comment', () => {
    const sql = '-- DROP COLUMN cũ đã xoá ở lần trước\nALTER TABLE "Post" ADD COLUMN "a" TEXT;';

    expect(findBreakingStatements(sql)).toEqual([]);
  });

  it('Cho qua khi có dòng -- allow-breaking', () => {
    const sql = '-- allow-breaking\nALTER TABLE "Task" DROP COLUMN "priority";';

    expect(findBreakingStatements(sql)).toEqual([]);
  });
});
