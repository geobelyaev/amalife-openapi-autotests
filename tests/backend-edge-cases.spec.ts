import { test, expect } from '@playwright/test';
import { createAuthenticatedParent } from '../helpers/auth';
import { ChildrenClient } from '../api/ChildrenClient';
import { TasksClient } from '../api/TasksClient';
import { FamilyClient } from '../api/FamilyClient';

test.describe('Backend Edge Cases (Блок 4): защита от дублей XP, челленджи и валидация промокодов', () => {
  let tokenA: string;
  let childId: string;

  test.beforeAll(async ({ request }) => {
    const parentA = await createAuthenticatedParent(request, 'edge');
    tokenA = parentA.token;

    const childrenApi = new ChildrenClient(request, tokenA);
    const childRes = await childrenApi.create({ name: 'Дима', age: 11 });
    expect(childRes.ok()).toBeTruthy();
    const childBody = await childRes.json();
    childId = childBody.id ?? childBody.child?.id ?? childBody.childId;
  });

  test('Защита от двойного начисления XP/баллов при повторном завершении задачи', async ({ request }) => {
    const childrenApi = new ChildrenClient(request, tokenA);
    const tasksApi = new TasksClient(request, tokenA);
    const today = new Date().toISOString().split('T')[0];

    // 1. Создаём задачу на 30 баллов
    const createTaskRes = await tasksApi.create({
      childId,
      title: 'Сделать домашку по математике',
      points: 30,
      date: today,
    });
    expect(createTaskRes.status()).toBe(201);
    const createdTask = await createTaskRes.json();
    const taskId = createdTask.id ?? createdTask.task?.id;

    // 2. Получаем taskLogId
    const listRes = await tasksApi.getList({ childId, date: today, includeCompleted: true });
    const listBody = await listRes.json();
    const tasksArray = Array.isArray(listBody) ? listBody : listBody.tasks ?? [];
    const foundTask = tasksArray.find((t: any) => t.id === taskId);
    const taskLogId = foundTask?.todayLog?.id ?? foundTask?.log?.id ?? foundTask?.taskLogId;
    expect(taskLogId).toBeTruthy();

    // 3. Первый раз отмечаем задачу выполненной
    const firstComplete = await tasksApi.complete(taskLogId, today);
    expect(firstComplete.ok()).toBeTruthy();

    const childrenAfterFirst = await childrenApi.getAll();
    const childrenBody1 = await childrenAfterFirst.json();
    const list1 = Array.isArray(childrenBody1) ? childrenBody1 : childrenBody1.children ?? [];
    const child1 = list1.find((c: any) => c.id === childId);
    const pointsAfterFirst = child1?.points ?? child1?.balance ?? child1?.totalPoints ?? 0;

    // 4. Отправляем ПОВТОРНЫЙ запрос на выполнение той же задачи
    const secondComplete = await tasksApi.complete(taskLogId, today);

    if (secondComplete.ok()) {
      const childrenAfterSecond = await childrenApi.getAll();
      const childrenBody2 = await childrenAfterSecond.json();
      const list2 = Array.isArray(childrenBody2) ? childrenBody2 : childrenBody2.children ?? [];
      const child2 = list2.find((c: any) => c.id === childId);
      const pointsAfterSecond = child2?.points ?? child2?.balance ?? child2?.totalPoints ?? 0;

      expect(pointsAfterSecond).toBe(pointsAfterFirst);
    } else {
      expect([400, 409]).toContain(secondComplete.status());
    }
  });

  test('Ролевая защита (RBAC): родитель не может запрашивать детские челленджи (403 CHILD_ONLY)', async ({ request }) => {
    const familyApi = new FamilyClient(request, tokenA);
    const challengesRes = await familyApi.getChallenges();
    expect(challengesRes.status()).toBe(403);
    const body = await challengesRes.json();
    expect(body.code).toBe('CHILD_ONLY');
  });

  test('Валидация промокодов: ошибка DTO при отрицательной цене (400) и несуществующий промокод', async ({ request }) => {
    const familyApi = new FamilyClient(request, tokenA);

    const invalidDtoRes = await familyApi.validatePromo({
      code: '',
      tier: 'premium',
      originalPrice: -100,
      planDurationMonths: 0,
    });
    expect(invalidDtoRes.status()).toBe(400);

    const nonExistentPromo = await familyApi.getPromoByCode('NON_EXISTENT_CODE_2026');
    expect([400, 404]).toContain(nonExistentPromo.status());
  });
});
