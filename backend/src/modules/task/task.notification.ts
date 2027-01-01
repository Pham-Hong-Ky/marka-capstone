import notificationRepository from '../notification/notification.repository.js';
import workspaceRepository from '../workspace/workspace.repository.js';

export const notifyTaskAssigned = async (params: {
  workspaceId: string;
  taskId: string;
  taskTitle: string;
  assigneeId: string;
  actorId: string;
  dueAt: Date | null;
}) => {
  const { workspaceId, taskId, taskTitle, assigneeId, actorId, dueAt } = params;
  if (assigneeId === actorId) {
    return;
  }

  await notificationRepository.createNotification({
    userId: assigneeId,
    workspaceId,
    type: 'TASK_ASSIGNED',
    payload: {
      taskId,
      taskTitle,
      dueAt: dueAt?.toISOString() ?? null,
      assignedById: actorId,
    },
  });
};

export const notifyTaskStatusChanged = async (params: {
  workspaceId: string;
  taskId: string;
  taskTitle: string;
  status: string;
  actorId: string;
  actorRole: 'OWNER' | 'CONTENT_CREATOR';
  assigneeId: string | null;
}) => {
  const { workspaceId, taskId, taskTitle, status, actorId, actorRole, assigneeId } = params;

  const recipientIds =
    actorRole === 'OWNER'
      ? assigneeId
        ? [assigneeId]
        : []
      : await workspaceRepository.findOwnerIds(workspaceId);

  const uniqueRecipientIds = [...new Set(recipientIds)].filter((id) => id !== actorId);

  await Promise.all(
    uniqueRecipientIds.map((userId) =>
      notificationRepository.createNotification({
        userId,
        workspaceId,
        type: 'TASK_STATUS_CHANGED',
        payload: { taskId, taskTitle, status, changedById: actorId },
      })
    )
  );
};

interface DeadlineTask {
  id: string;
  workspaceId: string;
  title: string;
dueAt: Date | null;
  assigneeId: string | null;
}

type DeadlineType = 'TASK_DUE_SOON' | 'TASK_OVERDUE';

const notifyTaskDeadlines = async (type: DeadlineType, tasks: DeadlineTask[]) => {
  const items = tasks.flatMap((task) =>
    task.assigneeId && task.dueAt
      ? [
          {
            userId: task.assigneeId,
            workspaceId: task.workspaceId,
            type,
            payload: { taskId: task.id, taskTitle: task.title, dueAt: task.dueAt.toISOString() },
          },
        ]
      : []
  );

  const { count } = await notificationRepository.createNotifications(items);
  return count;
};

export const notifyTasksDueSoon = (tasks: DeadlineTask[]) => notifyTaskDeadlines('TASK_DUE_SOON', tasks);

export const notifyTasksOverdue = (tasks: DeadlineTask[]) => notifyTaskDeadlines('TASK_OVERDUE', tasks);

export default {
  notifyTaskAssigned,
  notifyTaskStatusChanged,
  notifyTasksDueSoon,
  notifyTasksOverdue,
};
