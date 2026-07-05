const axios = require('axios');

const client = axios.create({
  baseURL: process.env.API_BASE_URL || 'http://localhost:8080',
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

async function main() {
  try {
    console.log('Logging in as super admin...');
    const loginResp = await client.post('/api/auth/login', { phone: '0900000000', password: 'Admin@2024!' });
    const token = loginResp?.data?.data?.token;
    if (!token) {
      console.error('Login failed, no token returned:', JSON.stringify(loginResp.data));
      process.exit(1);
    }
    console.log('Token acquired.');
    client.defaults.headers.common['Authorization'] = `Bearer ${token}`;

    console.log('Creating school...');
    const schoolPayload = { name: 'E2E Test School', address: '123 Test Ave', phone: '0999999999', logoUrl: '' };
    const createSchoolResp = await client.post('/api/superadmin/schools', schoolPayload);
    const school = createSchoolResp?.data?.data;
    console.log('Create school response:', JSON.stringify(createSchoolResp.data));
    if (!school?.id) {
      console.error('School creation failed');
      process.exit(1);
    }
    const schoolId = school.id;

    console.log('Verifying school appears in list...');
    const listResp = await client.get('/api/superadmin/schools');
    const schools = listResp?.data?.data || [];
    const found = schools.find(s => s.id === schoolId);
    if (!found) {
      console.error('Created school not found in list');
      process.exit(1);
    }
    console.log('School verified in list.');

    console.log('Creating admin for school...');
    const adminPayload = { name: 'E2E Admin', phone: '0900000001', password: 'Admin@2024!', schoolId };
    const createAdminResp = await client.post('/api/superadmin/admins', adminPayload);
    console.log('Create admin response:', JSON.stringify(createAdminResp.data));
    const admin = createAdminResp?.data?.data;
    if (!admin?.id) {
      console.error('Admin creation failed');
      process.exit(1);
    }

    console.log('Verifying admin appears in admins by school...');
    const adminsResp = await client.get(`/api/superadmin/admins/school/${schoolId}`);
    const admins = adminsResp?.data?.data || [];
    const adminFound = admins.find(a => a.id === admin.id || a.phone === admin.phone);
    if (!adminFound) {
      console.error('Created admin not found in list');
      process.exit(1);
    }

    console.log('E2E flow successful: school and admin created and verified.');
    console.log({ school, admin });
    process.exit(0);
  } catch (err) {
    console.error('E2E script error:', err?.response?.data || err.message || err);
    process.exit(1);
  }
}

main();
