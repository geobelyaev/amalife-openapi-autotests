import { test, expect } from '@playwright/test';
import { createAuthenticatedParent } from '../helpers/auth';
import { RewardsClient } from '../api/RewardsClient';

test.describe('Rewards: CRUD наград, валидация стоимости и изоляция семей (IDOR)', () => {
  let tokenA: string;
  let tokenB: string;

  test.beforeAll(async ({ request }) => {
    const parentA = await createAuthenticatedParent(request, 'rewardA');
    const parentB = await createAuthenticatedParent(request, 'rewardB');

    tokenA = parentA.token;
    tokenB = parentB.token;
  });

  test('Полный CRUD-цикл награды: создание -> чтение -> обновление -> удаление', async ({ request }) => {
    const rewardsA = new RewardsClient(request, tokenA);

    // 1. CREATE
    const createRes = await rewardsA.create({
      title: 'Поход в кино',
      description: 'Билет на любой дневной сеанс',
      pointsCost: 100,
      emoji: '🎬',
    });
    expect(createRes.status()).toBe(201);
    const createdBody = await createRes.json();
    const rewardId = createdBody.id ?? createdBody.reward?.id;
    expect(rewardId).toBeTruthy();

    // 2. READ
    const listRes = await rewardsA.getAll();
    expect(listRes.ok()).toBeTruthy();
    const listBody = await listRes.json();
    const rewardsArray = Array.isArray(listBody) ? listBody : listBody.rewards ?? [];
    const foundReward = rewardsArray.find((r: any) => r.id === rewardId);
    expect(foundReward?.title).toBe('Поход в кино');
    expect(foundReward?.costPoints).toBe(100);

    // 3. UPDATE
    const updateRes = await rewardsA.update(rewardId, {
      title: 'Поход в кино + попкорн',
      pointsCost: 150,
    });
    expect(updateRes.ok()).toBeTruthy();

    // 4. DELETE
    const deleteRes = await rewardsA.delete(rewardId);
    expect(deleteRes.ok()).toBeTruthy();
  });

  test('Негативный: ошибка валидации (400) при нулевой/отрицательной стоимости и пустом названии', async ({ request }) => {
    const rewardsA = new RewardsClient(request, tokenA);
    const badRewardRes = await rewardsA.create({ title: '', pointsCost: 0 });
    expect(badRewardRes.status()).toBe(400);
  });

  test('Безопасность (IDOR): чужой родитель не может изменить или удалить награду другой семьи', async ({ request }) => {
    const rewardsA = new RewardsClient(request, tokenA);
    const rewardsB = new RewardsClient(request, tokenB);

    const createRes = await rewardsA.create({
      title: 'Личная награда семьи А',
      pointsCost: 50,
      emoji: '🎁',
    });
    expect(createRes.status()).toBe(201);
    const createdBody = await createRes.json();
    const rewardIdA = createdBody.id ?? createdBody.reward?.id;

    const updateForeignRes = await rewardsB.update(rewardIdA, {
      title: 'Взломанная награда',
      pointsCost: 1,
    });
    expect([403, 404]).toContain(updateForeignRes.status());

    const deleteForeignRes = await rewardsB.delete(rewardIdA);
    expect([403, 404]).toContain(deleteForeignRes.status());
  });
});
