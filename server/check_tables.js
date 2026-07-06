const m = require('mysql2/promise');

(async () => {
  const c = await m.createConnection({
    host: 'localhost', port: 3306, user: 'root', password: '0609', database: 'db_security'
  });

  const tables = ['data_assets', 'security_policies', 'audit_logs', 'risk_alerts', 'data_access_log', 'login_log', 'operation_log', 'permission_log'];
  
  for (const table of tables) {
    try {
      const [cols] = await c.query(`SHOW COLUMNS FROM \`${table}\``);
      console.log(`\n=== ${table} ===`);
      cols.forEach(c => console.log(`  ${c.Field} (${c.Type})`));
    } catch (e) {
      console.log(`\n=== ${table} === NOT FOUND`);
    }
  }

  await c.end();
})();
