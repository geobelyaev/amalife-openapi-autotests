import { test, expect } from '@playwright/test';
import { createAuthenticatedParent } from '../helpers/auth';
import { ChildrenClient } from '../api/ChildrenClient';
import { TasksClient } from '../api/TasksClient';

test.describe('Tasks: CRUD задач, выполнение, валидация и изоляция семей (IDOR)', () => {

  test('Полный жизненный цикл задачи: создание -> чтение -> обновление -> выполнение -> удаление', async ({ request }) => {
    const parent = await createAuthenticatedParent(request, 'familyA');
    const childrenApi = new ChildrenClient(request, parent.token);
    const tasksApi = new TasksClient(request, parent.token);

    // 1. Создаём профиль ребёнка
    const childRes = await childrenApi.create({ name: 'Маша', age: 10 });
    expect(childRes.ok()).toBeTruthy();
    const childBody = await childRes.json();
    const childId = childBody.id ?? childBody.child?.id ?? childBody.childId;
    expect(childId).toBeTruthy();

    // 2. CREATE: Создаём задачу
    const today = new Date().toISOString().split('T')[0];
    const createRes = await tasksApi.create({
      childId,
      title: 'Убрать комнату',
      points: 15,
      emoji: '🧹',
      date: today,
    });
    expect(createRes.status()).toBe(201);
    const createdTask = await createRes.json();
    const taskId = createdTask.id ?? createdTask.task?.id;
    expect(taskId).toBeTruthy();

    // 3. READ: Проверяем задачу в списке
    const listRes = await tasksApi.getList({ childId, date: today, includeCompleted: true });
    expect(listRes.ok()).toBeTruthy();
    const listBody = await listRes.json();
    const tasksArray = Array.isArray(listBody) ? listBody : listBody.tasks ?? [];
    const foundTask = tasksArray.find((t: any) => t.id === taskId);
    expect(foundTask?.title).toBe('Убрать комнату');

    // 4. UPDATE: Редактируем задачу
    const updateRes = await tasksApi.update(taskId, { title: 'Убрать комнату и пропылесосить', points: 25 });
    expect(updateRes.ok()).toBeTruthy();

    // 5. COMPLETE: Отмечаем выполненной
    const taskLogId = foundTask.todayLog?.id ?? foundTask.log?.id ?? foundTask.taskLogId;
    if (taskLogId) {
      const completeRes = await tasksApi.complete(taskLogId, today);
      expect(completeRes.ok()).toBeTruthy();
    }

    // 6. DELETE: Удаляем задачу
    const deleteRes = await tasksApi.delete(taskId, today);
    expect(deleteRes.ok()).toBeTruthy();
  });

  test('Негативный: ошибка валидации (400) при пустом названии и отрицательных баллах', async ({ request }) => {
    const parent = await createAuthenticatedParent(request, 'val');
    const childrenApi = new ChildrenClient(request, parent.token);
    const tasksApi = new TasksClient(request, parent.token);

    const childRes = await childrenApi.create({ name: 'Петя', age: 8 });
    const childBody = await childRes.json();
    const childId = childBody.id ?? childBody.child?.id ?? childBody.childId;

    const badTaskRes = await tasksApi.create({ childId, title: '', points: -10 });
    expect(badTaskRes.status()).toBe(400);
  });

  test('Безопасность (IDOR): чужой родитель не может получить или удалить задачу другой семьи', async ({ request }) => {
    const today = new Date().toISOString().split('T')[0];

    // Семья А
    const parentA = await createAuthenticatedParent(request, 'owner');
    const childrenApiA = new ChildrenClient(request, parentA.token);
    const tasksApiA = new TasksClient(request, parentA.token);

    const childRes = await childrenApiA.create({ name: 'Алиса', age: 9 });
    const childBody = await childRes.json();
    const childIdA = childBody.id ?? childBody.child?.id ?? childBody.childId;

    const taskRes = await tasksApiA.create({ childId: childIdA, title: 'Секретная задача семьи А', points: 20, date: today });
    const taskBody = await taskRes.json();
    const taskIdA = taskBody.id ?? taskBody.task?.id;

    // Семья Б
    const parentB = await createAuthenticatedParent(request, 'intruder');
    const tasksApiB = new TasksClient(request, parentB.token);

    const getForeignTask = await tasksApiB.getById(taskIdA);
    expect([403, 404]).toContain(getForeignTask.status());

    const deleteForeignTask = await tasksApiB.delete(taskIdA, today);
    expect([403, 404]).toContain(deleteForeignTask.status());
  });
});
