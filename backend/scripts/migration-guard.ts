export const ALLOW_MARKER = '-- allow-breaking';

const BREAKING_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'DROP TABLE', pattern: /\bDROP\s+TABLE\b/i },
  { label: 'DROP COLUMN', pattern: /\bDROP\s+COLUMN\b/i },
  { label: 'RENAME', pattern: /\bRENAME\b/i },
];

const stripSqlComments = (sql: string): string => sql.replace(/--.*$/gm, '');

export const findBreakingStatements = (sql: string): string[] => {
  if (sql.includes(ALLOW_MARKER)) return [];

  const code = stripSqlComments(sql);
  return BREAKING_PATTERNS.filter(({ pattern }) => pattern.test(code)).map(({ label }) => label);
};
