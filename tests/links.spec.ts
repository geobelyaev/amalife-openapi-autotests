import { test, expect } from '@playwright/test';
import { createAuthenticatedParent } from '../helpers/auth';

test.describe('Family Invites & Short Links (Блок 5): генерация, статусы и невалидные коды', () => {
  let headersA: { Authorization: string };
  let headersB: { Authorization: string };

  test.beforeAll(async ({ request }) => {
    const parentA = await createAuthenticatedParent(request, 'invOwner');
    const parentB = await createAuthenticatedParent(request, 'invGuest');

    headersA = { Authorization: `Bearer ${parentA.token}` };
    headersB = { Authorization: `Bearer ${parentB.token}` };
  });

  test('Проверка статуса инвайтов семьи и списка заявок на вступление', async ({ request }) => {
    // 1. Получаем текущий статус инвайта и участников семьи
    const statusRes = await request.get('/api/mobile/family/invite/status', {
      headers: headersA,
    });
    expect(statusRes.ok(), `Ошибка получения статуса инвайта: ${await statusRes.text()}`).toBeTruthy();

    // 2. Получаем список ожидающих заявок на вступление в семью
    const requestsRes = await request.get('/api/mobile/family/join-requests', {
      headers: headersA,
    });
    expect(requestsRes.ok(), `Ошибка получения списка заявок: ${await requestsRes.text()}`).toBeTruthy();
  });

  test('Генерация инвайт-кода семьи (учёт требования подписки)', async ({ request }) => {
    const inviteRes = await request.post('/api/mobile/family/invite', {
      headers: headersA,
      data: {},
    });

    // Согласно спецификации эндпоинт требует подписку (subscription required):
    // без подписки ожидаем 403, при наличии тестовой подписки — 201 с кодом приглашения
    expect([201, 403]).toContain(inviteRes.status());
  });

  test('Негативный: попытка вступить в семью по несуществующему инвайт-коду (/join)', async ({ request }) => {
    const joinRes = await request.post('/api/mobile/family/join', {
      headers: headersB,
      data: {
        inviteCode: 'INVALID_CODE_999999',
        code: 'INVALID_CODE_999999',
      },
    });
    expect([400, 404]).toContain(joinRes.status());
  });

  test('Негативный: попытка одобрить несуществующую заявку на вступление (/join-requests/{id}/approve)', async ({ request }) => {
    const approveRes = await request.post('/api/mobile/family/join-requests/00000000-0000-0000-0000-000000000000/approve', {
      headers: headersA,
      data: {},
    });
    expect([400, 404]).toContain(approveRes.status());
  });
});
