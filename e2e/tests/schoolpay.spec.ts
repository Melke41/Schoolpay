import { test, expect } from '@playwright/test';

const API_URL = process.env.E2E_API_URL || 'http://localhost:8080/api';
const PARENT_PHONE = process.env.E2E_PARENT_PHONE || '0911000001';
const PARENT_PIN = process.env.E2E_PARENT_PIN || '1234';
const ADMIN_PHONE = process.env.E2E_ADMIN_PHONE || '0911000002';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'Admin@123!';

test.describe('SchoolPay Critical E2E Flows (R1–R4 Aligned)', () => {
  test('Public landing hero checkout card + ROI orange card + /plans vs /register separation', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Student Fee Checkout')).toBeVisible();
    await expect(page.getByText('Abebe Kebede')).toBeVisible();
    await expect(page.getByText(/Grade 8 tuition & bus/i)).toBeVisible();
    await expect(page.getByText('ETB 1,200.00')).toBeVisible();
    await expect(page.getByRole('button', { name: /Proceed to payment/i })).toBeVisible();
    await expect(page.getByText(/Accepted payment methods/i)).toHaveCount(0);

    await page.goto('/plans');
    await expect(page.getByText(/ETB\s*1,500/i)).toBeVisible();

    await page.goto('/register');
    await expect(page.getByText(/ETB\s*1,500/i)).toHaveCount(0);
  });

  test('Parent login -> select fee -> pay via Chapa mock -> return -> receipt', async ({ page }) => {
    await page.goto('/login');

    await page.getByRole('button', { name: /Parent/i }).click();
    await page.getByPlaceholder(/09/i).fill(PARENT_PHONE);
    await page.getByPlaceholder(/PIN/i).fill(PARENT_PIN);
    await page.getByRole('button', { name: /Sign In|Login/i }).click();

    await expect(page).toHaveURL(/\/parent\/home/);

    await page.goto('/parent/pay');
    await expect(page.getByText(/Chapa/i)).toBeVisible();

    const payButton = page.getByRole('button', { name: /Pay/i }).first();
    await payButton.click();

    await expect(page).toHaveURL(/\/parent\/payment\/result/, { timeout: 20_000 });
    await expect(page.getByText(/Payment Successful!/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /View Receipt/i })).toBeVisible();
  });

  test('Admin login -> dashboard -> CSV student import', async ({ page }) => {
    await page.goto('/login');

    await page.getByPlaceholder(/09/i).fill(ADMIN_PHONE);
    await page.getByPlaceholder(/Password/i).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /Sign In|Login/i }).click();

    await expect(page).toHaveURL(/\/admin\/dashboard/);

    await page.goto('/admin/students');
    const csvContent = 'fullName,grade,parentName,parentPhone\nE2E Student,Grade 5,E2E Parent,0911998877\n';
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'students-e2e.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvContent, 'utf8'),
    });

    await expect(page.getByText(/E2E Student/i)).toBeVisible({ timeout: 10_000 });
  });

  test('Cross-tenant access attempt must fail with 403 or 404', async ({ request }) => {
    const loginRes = await request.post(`${API_URL}/auth/login`, {
      data: { phone: ADMIN_PHONE, password: ADMIN_PASSWORD },
    });
    expect(loginRes.ok()).toBeTruthy();
    const loginJson = await loginRes.json();
    const token = loginJson.data.token;

    const crossTenantRes = await request.get(`${API_URL}/admin/students/999999`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect([403, 404]).toContain(crossTenantRes.status());
  });
});
