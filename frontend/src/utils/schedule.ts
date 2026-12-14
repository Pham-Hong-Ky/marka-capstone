import { endOfMonth, endOfWeek, format, startOfMonth, startOfWeek } from 'date-fns';
import type { ScheduleItem } from '@/services/schedule';

export const getCalendarRange = (month: Date) => ({
  start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
  end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
});

// Lịch hiển thị theo đúng mốc backend dùng để lọc khoảng ngày (scheduledAt,
// fallback createdAt). publishedAt có thể lệch ngày khi đăng trễ qua nửa đêm.
export const getScheduleDate = (schedule: ScheduleItem): Date =>
  new Date(schedule.scheduledAt ?? schedule.createdAt);

export const toDayKey = (date: Date): string => format(date, 'yyyy-MM-dd');

export const PUBLISH_POLL_INTERVAL_MS = 5000;

const MAX_WAIT_POLL_INTERVAL_MS = 60_000;

const msUntilDue = (schedule: ScheduleItem): number => {
  if (schedule.status === 'PROCESSING') return 0;
  if (schedule.status !== 'SCHEDULED') return Infinity;
  const time = schedule.retryAt ?? schedule.scheduledAt;
  return time ? new Date(time).getTime() - Date.now() : 0;
};

// Lịch chưa đến hạn (hẹn giờ, chờ thử lại) vẫn phải hẹn lần tải sau, nếu không màn hình đứng yên
// khi đến giờ. Chặn trên để không vượt giới hạn của timer và bắt được thay đổi từ nơi khác.
export const getPublishPollInterval = (schedules: ScheduleItem[] = []): number | false => {
  const wait = Math.min(...schedules.map(msUntilDue));
  if (wait === Infinity) return false;
  return Math.min(Math.max(wait, PUBLISH_POLL_INTERVAL_MS), MAX_WAIT_POLL_INTERVAL_MS);
};
