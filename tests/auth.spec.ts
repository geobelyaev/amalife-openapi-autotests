import { test, expect } from '@playwright/test';

test.describe('Auth: Регистрация, OTP и сессии родителя', () => {
  const uniqueId = `${Date.now()}.${Math.floor(Math.random() * 1000)}`;
  const email = `e2e.student.${uniqueId}@amalife.dev`;
  const password = 'TestPassword123!';
  const name = 'Тестовый Родитель';

  test('Полный цикл: регистрация -> получение OTP -> верификация -> логин -> refresh', async ({ request }) => {
    // 1. Регистрация родителя
    const signUpRes = await request.post('/api/auth/sign-up/email', {
      data: { email, password, name },
    });
    expect(signUpRes.ok(), `Ошибка регистрации: ${await signUpRes.text()}`).toBeTruthy();

    // 2. Получаем 6-значный OTP через Dev-ручку
    const otpRes = await request.get('/api/auth/e2e/otp', {
      params: { email },
    });
    expect(otpRes.ok(), `Не удалось получить OTP: ${await otpRes.text()}`).toBeTruthy();
    const { otp } = await otpRes.json();
    expect(otp).toMatch(/^\d{6}$/);

    // 3. Подтверждаем email с помощью OTP
    const verifyRes = await request.post('/api/auth/email-otp/verify-email', {
      data: { email, otp },
    });
    expect(verifyRes.ok(), `Ошибка верификации OTP: ${await verifyRes.text()}`).toBeTruthy();

    // 4. Входим по email и паролю
    const signInRes = await request.post('/api/auth/sign-in/email', {
      data: { email, password },
    });
    expect(signInRes.ok(), `Ошибка входа: ${await signInRes.text()}`).toBeTruthy();
    
    const signInBody = await signInRes.json();
    expect(signInBody.success).toBe(true);
    expect(signInBody.session?.token).toBeTruthy();
    expect(signInBody.session?.refreshToken).toBeTruthy();

    // 5. Обновляем сессию через refreshToken
    const refreshRes = await request.post('/api/auth/refresh', {
      data: { refreshToken: signInBody.session.refreshToken },
    });
    expect(refreshRes.ok(), `Ошибка refresh: ${await refreshRes.text()}`).toBeTruthy();
    const refreshBody = await refreshRes.json();
    
    const newToken = refreshBody.session?.token ?? refreshBody.token;
    expect(newToken).toBeTruthy();
  });

  test('Негативный: вход через Google Sign-In отключён (403)', async ({ request }) => {
    const googleRes = await request.post('/api/mobile/auth/google', {
      data: { idToken: 'fake-google-token' },
    });
    expect(googleRes.status()).toBe(403);
  });
});
