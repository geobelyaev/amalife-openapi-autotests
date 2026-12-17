import { APIRequestContext, expect } from '@playwright/test';

export interface AuthSession {
  token: string;
  refreshToken: string;
  email: string;
  userId: string;
  parentId: string;
  familyId: string;
}

export async function createAuthenticatedParent(
  request: APIRequestContext,
  prefix = 'parent'
): Promise<AuthSession> {
  const uniqueId = `${Date.now()}.${Math.floor(Math.random() * 10000)}`;
  const email = `e2e.${prefix}.${uniqueId}@amalife.dev`;
  const password = 'TestPassword123!';
  const name = `Тест ${prefix}`;

  // 1. Регистрация аккаунта (с защитой от 429 Rate Limit)
  let signUpRes = await request.post('/api/auth/sign-up/email', {
    data: { email, password, name },
  });
  if (signUpRes.status() === 429) {
    await new Promise((r) => setTimeout(r, 61_000));
    signUpRes = await request.post('/api/auth/sign-up/email', {
      data: { email, password, name },
    });
  }
  expect(signUpRes.ok(), `Sign-up failed: ${await signUpRes.text()}`).toBeTruthy();

  // 2. Получение 6-значного OTP кода
  const otpRes = await request.get('/api/auth/e2e/otp', { params: { email } });
  expect(otpRes.ok(), `OTP fetch failed: ${await otpRes.text()}`).toBeTruthy();
  const { otp } = await otpRes.json();

  // 3. Подтверждение почты
  const verifyRes = await request.post('/api/auth/email-otp/verify-email', {
    data: { email, otp },
  });
  expect(verifyRes.ok(), `Verify failed: ${await verifyRes.text()}`).toBeTruthy();

  // 4. Вход и получение токена
  const signInRes = await request.post('/api/auth/sign-in/email', {
    data: { email, password },
  });
  expect(signInRes.ok(), `Sign-in failed: ${await signInRes.text()}`).toBeTruthy();
  const body = await signInRes.json();
  const token = body.session.token;

  // 5. Онбординг родителя — создаём семью и получаем parentId
  const onboardingRes = await request.post('/api/mobile/onboarding/parent', {
    headers: { Authorization: `Bearer ${token}` },
    data: { firstName: name, country: 'RU' },
  });
  expect(onboardingRes.ok(), `Parent onboarding failed: ${await onboardingRes.text()}`).toBeTruthy();
  const onboardingBody = await onboardingRes.json();

  return {
    token,
    refreshToken: body.session.refreshToken,
    email,
    userId: body.user.id,
    parentId: onboardingBody.parentId,
    familyId: onboardingBody.familyId,
  };
}
