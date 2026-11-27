
import axios from 'axios';

const API_URL = 'http://localhost:3000/api';

async function testUserLimits() {
    try {
        console.log('--- Testing User Limits ---');

        // 1. Login as admin
        const loginRes = await axios.post(`${API_URL}/auth/login`, {
            username: 'kumar_admin',
            password: 'password123'
        });
        const token = loginRes.data.data.token;
        console.log('✅ Logged in as kumar_admin');

        // 2. Get Users and Check Limit Info
        const usersRes = await axios.get(`${API_URL}/users`, {
            headers: { Authorization: `Bearer ${token}` }
        });

        const { maxUsers, packageName, users } = usersRes.data.data;
        console.log(`ℹ️ Package: ${packageName}, Max Users: ${maxUsers}, Current Users: ${users.length}`);

        if (maxUsers === undefined || packageName === undefined) {
            console.error('❌ Failed: maxUsers or packageName missing in response');
            process.exit(1);
        } else {
            console.log('✅ Fetched user limit info successfully');
        }

        // 3. Try to exceed limit
        const remaining = maxUsers - users.length;
        console.log(`ℹ️ Slots remaining: ${remaining}`);

        if (remaining > 0) {
            console.log('--- Filling up remaining slots ---');
            for (let i = 0; i < remaining; i++) {
                const username = `testuser_${Date.now()}_${i}`;
                await axios.post(`${API_URL}/users`, {
                    username,
                    fullName: 'Test User',
                    password: 'password123',
                    role: 'Cashier'
                }, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                console.log(`✅ Created user ${username}`);
            }
        }

        console.log('--- Attempting to create one more user (should fail) ---');
        try {
            await axios.post(`${API_URL}/users`, {
                username: `overflow_${Date.now()}`,
                fullName: 'Overflow User',
                password: 'password123',
                role: 'Cashier'
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            console.error('❌ Failed: User creation should have been blocked!');
        } catch (error: any) {
            if (error.response && error.response.status === 403) {
                console.log('✅ Blocked excessive user creation as expected (403)');
            } else {
                console.error('❌ Unexpected error:', error.message);
            }
        }

    } catch (error: any) {
        console.error('Test failed:', error.message);
        if (error.response) {
            console.error('Response data:', error.response.data);
        }
    }
}

testUserLimits();
