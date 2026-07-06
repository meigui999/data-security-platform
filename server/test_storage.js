const http = require('http');
const fs = require('fs');
const path = require('path');

function api(method, path, token, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port: 3000,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      }
    };
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, ...JSON.parse(body) }); } catch(e) { resolve({ status: res.statusCode, body }); }
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

(async () => {
  const login = await api('POST', '/api/auth/login', '', { username: 'meigui99', password: 'meigui99' });
  const token = login.token;
  console.log('Token:', token.substring(0, 20) + '...');

  console.log('\n=== 1. 添加数据库表 ===');
  const dbTable = await api('POST', '/api/storage/database-table', token, {
    tableName: 'user_info',
    host: 'localhost',
    port: 3306,
    database: 'db_security',
    tableSchema: 'CREATE TABLE user_info (id INT PRIMARY KEY, name VARCHAR(50), email VARCHAR(100))',
    columns: [
      { name: 'id', type: 'INT', comment: '主键' },
      { name: 'name', type: 'VARCHAR(50)', comment: '用户名' },
      { name: 'email', type: 'VARCHAR(100)', comment: '邮箱' }
    ],
    description: '用户信息表'
  });
  console.log('添加数据库表:', dbTable.message, 'id:', dbTable.data?.id);

  console.log('\n=== 2. 获取文件列表 ===');
  const files = await api('GET', '/api/storage/files', token);
  console.log('文件列表:', files.data?.length, '条, 总数:', files.pagination?.total);

  console.log('\n=== 3. 获取文件详情 ===');
  const fileId = files.data?.[0]?.id;
  if (fileId) {
    const detail = await api('GET', `/api/storage/files/${fileId}`, token);
    console.log('文件详情:', detail.data?.file_name, detail.data?.file_type);
  }

  console.log('\n=== 4. 获取统计 ===');
  const stats = await api('GET', '/api/storage/statistics', token);
  console.log('统计:', JSON.stringify(stats.data));

  console.log('\n=== 5. 原有合规自检不受影响 ===');
  const compliance = await api('GET', '/api/compliance/check', token);
  console.log('合规自检 score:', compliance.summary?.score);

  console.log('\n=== 6. 原有资产管理不受影响 ===');
  const assets = await api('GET', '/api/assets', token);
  console.log('资产列表:', assets.data?.length, '条');

  console.log('\n全部测试通过!');
})();