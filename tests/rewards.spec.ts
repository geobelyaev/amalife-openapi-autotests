import { test, expect } from '@playwright/test';
import { createAuthenticatedParent } from '../helpers/auth';

test.describe('Rewards: CRUD наград, валидация стоимости и изоляция семей (IDOR)', () => {
  let headersA: { Authorization: string };
  let headersB: { Authorization: string };

  // Создаём две независимые семьи один раз перед запуском тестов этого файла
  test.beforeAll(async ({ request }) => {
    const parentA = await createAuthenticatedParent(request, 'rewardA');
    const parentB = await createAuthenticatedParent(request, 'rewardB');

    headersA = { Authorization: `Bearer ${parentA.token}` };
    headersB = { Authorization: `Bearer ${parentB.token}` };
  });

  test('Полный CRUD-цикл награды: создание -> чтение -> обновление -> удаление', async ({ request }) => {
    // 1. CREATE: Родитель создаёт награду в магазине семьи
    const createRes = await request.post('/api/mobile/rewards', {
      headers: headersA,
      data: {
        title: 'Поход в кино',
        description: 'Билет на любой дневной сеанс',
        pointsCost: 100,
        emoji: '🎬',
      },
    });
    expect(createRes.status(), `Ошибка создания награды: ${await createRes.text()}`).toBe(201);
    const createdBody = await createRes.json();
    const rewardId = createdBody.id ?? createdBody.reward?.id;
    expect(rewardId, `Не найден ID награды: ${JSON.stringify(createdBody)}`).toBeTruthy();

    // 2. READ: Запрашиваем список наград семьи и проверяем, что созданная награда там есть
    const listRes = await request.get('/api/mobile/rewards', {
      headers: headersA,
    });
    expect(listRes.ok()).toBeTruthy();
    const listBody = await listRes.json();
    const rewardsArray = Array.isArray(listBody) ? listBody : listBody.rewards ?? [];
    const foundReward = rewardsArray.find((r: any) => r.id === rewardId);
    expect(foundReward).toBeTruthy();
    expect(foundReward.title).toBe('Поход в кино');
     expect(foundReward.costPoints).toBe(100);

    // 3. UPDATE: Меняем название и стоимость награды
    const updateRes = await request.put(`/api/mobile/rewards/${rewardId}`, {
      headers: headersA,
      data: {
        title: 'Поход в кино + попкорн',
        pointsCost: 150,
      },
    });
    expect(updateRes.ok(), `Ошибка обновления награды: ${await updateRes.text()}`).toBeTruthy();

    // 4. DELETE: Удаляем награду (передаём пустой объект data: {} для Fastify)
    const deleteRes = await request.delete(`/api/mobile/rewards/${rewardId}`, {
      headers: headersA,
      data: {},
    });
    expect(deleteRes.ok(), `Ошибка удаления награды: ${await deleteRes.text()}`).toBeTruthy();
  });

  test('Негативный: ошибка валидации (400) при нулевой/отрицательной стоимости и пустом названии', async ({ request }) => {
    const badRewardRes = await request.post('/api/mobile/rewards', {
      headers: headersA,
      data: {
        title: '',
        pointsCost: 0,
      },
    });
    expect(badRewardRes.status()).toBe(400);
  });

  test('Безопасность (IDOR): чужой родитель не может изменить или удалить награду другой семьи', async ({ request }) => {
    // Семья А создаёт свою награду
    const createRes = await request.post('/api/mobile/rewards', {
      headers: headersA,
      data: {
        title: 'Личная награда семьи А',
        pointsCost: 50,
        emoji: '🎁',
      },
    });
    expect(createRes.status()).toBe(201);
    const createdBody = await createRes.json();
    const rewardIdA = createdBody.id ?? createdBody.reward?.id;

    // Семья Б пытается отредактировать чужую награду
    const updateForeignRes = await request.put(`/api/mobile/rewards/${rewardIdA}`, {
      headers: headersB,
      data: {
        title: 'Взломанная награда',
        pointsCost: 1,
      },
    });
    expect([403, 404]).toContain(updateForeignRes.status());

    // Семья Б пытается удалить чужую награду
    const deleteForeignRes = await request.delete(`/api/mobile/rewards/${rewardIdA}`, {
      headers: headersB,
      data: {},
    });
    expect([403, 404]).toContain(deleteForeignRes.status());
  });
});
