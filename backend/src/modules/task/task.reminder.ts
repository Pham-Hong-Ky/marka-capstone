import taskRepository from './task.repository.js';
import taskNotification from './task.notification.js';
import notificationRepository from '../notification/notification.repository.js';
import { addDays, getVnHour, startOfVnDay } from '../../utils/date.js';
import { getErrorMessage } from '../../utils/errorMessage.js';
import logger from '../../utils/logger.js';

export interface TaskReminderResult {
  skipped: boolean;
  dueSoon: number;
  overdue: number;
}

const sendReminders = async (label: string, send: () => Promise<number>) => {
  try {
    return await send();
  } catch (error) {
    logger.warn(`Không gửi được nhắc hạn ${label}: ${getErrorMessage(error)}`);
    return 0;
  }
};

export const runTaskReminders = async (
  now = new Date(),
  workspaceId?: string
): Promise<TaskReminderResult> => {
  if (getVnHour(now) !== 8) {
    return { skipped: true, dueSoon: 0, overdue: 0 };
  }

  const todayStart = startOfVnDay(now);
  const tomorrowStart = addDays(todayStart, 1);
  const dayAfterStart = addDays(todayStart, 2);

  const [dueSoonTasks, overdueTasks] = await Promise.all([
    taskRepository.findDueSoonTasks(tomorrowStart, dayAfterStart, workspaceId),
    taskRepository.findOverdueTasks(todayStart, workspaceId),
  ]);

  const tasks = [...dueSoonTasks, ...overdueTasks];
  const reminders = await notificationRepository.findTaskReminderKeys({
    userIds: [
      ...new Set(
        tasks.map((task) => task.assigneeId).filter((id): id is string => Boolean(id))
      ),
    ],
    taskIds: tasks.map((task) => task.id),
    types: ['TASK_DUE_SOON', 'TASK_OVERDUE'],
  });
  const sentKeys = new Set(
    reminders.map((item) => `${item.userId}|${item.type}|${item.taskId}|${item.dueAt}`)
  );
  const reminderKey = (task: (typeof tasks)[number], type: string) =>
    `${task.assigneeId}|${type}|${task.id}|${task.dueAt?.toISOString()}`;

  const pendingDueSoon = dueSoonTasks.filter(
    (task) => !sentKeys.has(reminderKey(task, 'TASK_DUE_SOON'))
  );
  const pendingOverdue = overdueTasks.filter(
    (task) => !sentKeys.has(reminderKey(task, 'TASK_OVERDUE'))
  );

  const dueSoon = await sendReminders('sắp đến hạn', () =>
    taskNotification.notifyTasksDueSoon(pendingDueSoon)
  );
  const overdue = await sendReminders('quá hạn', () =>
    taskNotification.notifyTasksOverdue(pendingOverdue)
  );

  return { skipped: false, dueSoon, overdue };
};

export default { runTaskReminders };
