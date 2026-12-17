import { test, expect } from '@playwright/test';
import { createAuthenticatedParent } from '../helpers/auth';
import { FamilyClient } from '../api/FamilyClient';

test.describe('Family Invites & Short Links (Блок 5): генерация, статусы и невалидные коды', () => {
  let tokenOwner: string;
  let tokenGuest: string;

  test.beforeAll(async ({ request }) => {
    const parentA = await createAuthenticatedParent(request, 'invOwner');
    const parentB = await createAuthenticatedParent(request, 'invGuest');

    tokenOwner = parentA.token;
    tokenGuest = parentB.token;
  });

  test('Проверка статуса инвайтов семьи и списка заявок на вступление', async ({ request }) => {
    const familyOwnerApi = new FamilyClient(request, tokenOwner);

    const statusRes = await familyOwnerApi.getInviteStatus();
    expect(statusRes.ok()).toBeTruthy();

    const requestsRes = await familyOwnerApi.getJoinRequests();
    expect(requestsRes.ok()).toBeTruthy();
  });

  test('Генерация инвайт-кода семьи (учёт требования подписки)', async ({ request }) => {
    const familyOwnerApi = new FamilyClient(request, tokenOwner);
    const inviteRes = await familyOwnerApi.createInvite();
    expect([201, 403]).toContain(inviteRes.status());
  });

  test('Негативный: попытка вступить в семью по несуществующему инвайт-коду (/join)', async ({ request }) => {
    const familyGuestApi = new FamilyClient(request, tokenGuest);
    const joinRes = await familyGuestApi.joinByCode('INVALID_CODE_999999');
    expect([400, 404]).toContain(joinRes.status());
  });

  test('Негативный: попытка одобрить несуществующую заявку на вступление (/join-requests/{id}/approve)', async ({ request }) => {
    const familyOwnerApi = new FamilyClient(request, tokenOwner);
    const approveRes = await familyOwnerApi.approveJoinRequest('00000000-0000-0000-0000-000000000000');
    expect([400, 404]).toContain(approveRes.status());
  });
});
