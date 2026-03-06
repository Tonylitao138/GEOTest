import 'dotenv/config';

const API = 'http://localhost:3001/api/v1';

async function main() {
  await fetch(`${API}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'dahuilanglitao@163.com' }),
  });
  const verifyRes = await fetch(`${API}/auth/verify`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'dahuilanglitao@163.com', code: '888888', type: 'login' }),
  });
  const { data: auth } = await verifyRes.json();
  const token = auth.accessToken;

  for (const mode of ['true', 'false']) {
    const res = await fetch(`${API}/admin/stats?paid_only=${mode}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    console.log(`\n=== paid_only=${mode} ===`);
    console.log(JSON.stringify(json, null, 2));
  }
}

main();
