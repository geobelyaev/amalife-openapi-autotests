import { test, expect } from '@playwright/test';
import { createAuthenticatedParent } from '../helpers/auth';

test.describe('Tasks: CRUD задач, выполнение, валидация и изоляция семей (IDOR)', () => {
  
  test('Полный жизненный цикл задачи: создание -> чтение -> обновление -> выполнение -> удаление', async ({ request }) => {
    // 1. Создаём родителя и семью
    const parent = await createAuthenticatedParent(request, 'familyA');
    const authHeaders = { Authorization: `Bearer ${parent.token}` };

    // 2. Создаём профиль ребёнка в семье
    const childRes = await request.post('/api/mobile/children', {
      headers: authHeaders,  
      data: { name: 'Маша', age: 10 },
    });
    expect(childRes.ok(), `Ошибка создания ребёнка: ${await childRes.text()}`).toBeTruthy();
    const childBody = await childRes.json();
    const childId = childBody.id ?? childBody.child?.id ?? childBody.childId;
    expect(childId, `Не найден ID ребёнка в ответе: ${JSON.stringify(childBody)}`).toBeTruthy();

    // 3. CREATE: Создаём задачу для ребёнка
    const today = new Date().toISOString().split('T')[0]; // Формат YYYY-MM-DD
    const createTaskRes = await request.post('/api/mobile/tasks', {
      headers: authHeaders,
      data: {
        childId,
        title: 'Убрать комнату',
        points: 15,
        emoji: '🧹',
        date: today,
      },
    });
    expect(createTaskRes.status()).toBe(201);
    const createdTask = await createTaskRes.json();
    const taskId = createdTask.id ?? createdTask.task?.id;
    expect(taskId).toBeTruthy();

    // 4. READ: Получаем список задач ребёнка и проверяем, что задача на месте
    const listRes = await request.get('/api/mobile/tasks', {
      headers: authHeaders,
      params: { childId, date: today, includeCompleted: true },
    });
    expect(listRes.ok()).toBeTruthy();
    const listBody = await listRes.json();
    const tasksArray = Array.isArray(listBody) ? listBody : listBody.tasks ?? [];
    const foundTask = tasksArray.find((t: any) => t.id === taskId);
    expect(foundTask).toBeTruthy();
    expect(foundTask.title).toBe('Убрать комнату');

    // 5. UPDATE: Редактируем название и награду задачи
    const updateRes = await request.put(`/api/mobile/tasks/${taskId}`, {
      headers: authHeaders,
      data: { title: 'Убрать комнату и пропылесосить', points: 25 },
    });
    expect(updateRes.ok()).toBeTruthy();

    // 6. COMPLETE: Отмечаем задачу выполненной по её TaskLog ID
    const taskLogId = foundTask.todayLog?.id ?? foundTask.log?.id ?? foundTask.taskLogId;
    if (taskLogId) {
      const completeRes = await request.post(`/api/mobile/tasks/${taskLogId}/complete`, {
        headers: authHeaders,
        data: { clientDate: today },
      });
      expect(completeRes.ok(), `Ошибка выполнения задачи: ${await completeRes.text()}`).toBeTruthy();
    }

    // 7. DELETE: Удаляем задачу (передаём обязательный параметр date и пустое тело для Fastify)
    const deleteRes = await request.delete(`/api/mobile/tasks/${taskId}`, {
      headers: authHeaders,
      params: { date: today },
      data: {},
    });
    expect(
      deleteRes.ok(),
      `Ошибка удаления (${deleteRes.status()}): ${await deleteRes.text()}`
    ).toBeTruthy();
  });

  test('Негативный: ошибка валидации (400) при пустом названии и отрицательных баллах', async ({ request }) => {
    const parent = await createAuthenticatedParent(request, 'val');
    const authHeaders = { Authorization: `Bearer ${parent.token}` };

    const childRes = await request.post('/api/mobile/children', {
      headers: authHeaders,
      data: { name: 'Петя', age: 8 },
    });
    const childBody = await childRes.json();
    const childId = childBody.id ?? childBody.child?.id ?? childBody.childId;

    // Отправляем невалидные данные (пустой title и points: -10)
    const badTaskRes = await request.post('/api/mobile/tasks', {
      headers: authHeaders,
      data: {
        childId,
        title: '',
        points: -10,
      },
    });
    expect(badTaskRes.status()).toBe(400);
  });

  test('Безопасность (IDOR): чужой родитель не может получить или удалить задачу другой семьи', async ({ request }) => {
    const today = new Date().toISOString().split('T')[0];

    // Семья А создаёт ребёнка и задачу
    const parentA = await createAuthenticatedParent(request, 'owner');
    const headersA = { Authorization: `Bearer ${parentA.token}` };

    const childRes = await request.post('/api/mobile/children', {
      headers: headersA,
      data: { name: 'Алиса', age: 9 },
    });
    const childBody = await childRes.json();
    const childIdA = childBody.id ?? childBody.child?.id ?? childBody.childId;

    const taskRes = await request.post('/api/mobile/tasks', {
      headers: headersA,
      data: { childId: childIdA, title: 'Секретная задача семьи А', points: 20, date: today },
    });
    const taskBody = await taskRes.json();
    const taskIdA = taskBody.id ?? taskBody.task?.id;

    // Регистрируем абсолютно постороннего родителя (Семья Б)
    const parentB = await createAuthenticatedParent(request, 'intruder');
    const headersB = { Authorization: `Bearer ${parentB.token}` };

    // Попытка Семьи Б прочитать задачу Семьи А
    const getForeignTask = await request.get(`/api/mobile/tasks/${taskIdA}`, {
      headers: headersB,
    });
    expect([403, 404]).toContain(getForeignTask.status());

    // Попытка Семьи Б удалить задачу Семьи А
    const deleteForeignTask = await request.delete(`/api/mobile/tasks/${taskIdA}`, {
      headers: headersB,
      params: { date: today },
      data: {},
    });
    expect([403, 404]).toContain(deleteForeignTask.status());
  });
});
