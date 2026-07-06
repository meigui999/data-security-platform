const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

// 数据库连接配置（从 .env 文件读取）
const dbConfig = {
  host: 'localhost',
  port: 3306,
  user: 'root',
  password: '0609',
  database: 'data-security-db',
  charset: 'utf8mb4',
  timezone: '+08:00'
};

async function resetAdminPassword() {
  let connection;
  
  try {
    console.log('🔑 开始重置 admin 用户密码...');
    
    // 1. 连接到数据库
    console.log('📡 正在连接数据库...');
    connection = await mysql.createConnection(dbConfig);
    console.log('✅ 数据库连接成功');
    
    // 2. 检查 admin 用户是否存在
    console.log('🔍 检查 admin 用户是否存在...');
    const [users] = await connection.execute(
      'SELECT id, username FROM sys_user WHERE username = ?',
      ['admin']
    );
    
    if (users.length === 0) {
      console.log('❌ 错误: 数据库中不存在 admin 用户');
      console.log('💡 请先确保 sys_user 表中有 username = "admin" 的记录');
      return;
    }
    
    const adminUser = users[0];
    console.log(`✅ 找到 admin 用户: ID=${adminUser.id}, 用户名=${adminUser.username}`);
    
    // 3. 使用 bcrypt 加密新密码
    console.log('🔒 正在加密密码...');
    const plainPassword = 'admin123';
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(plainPassword, saltRounds);
    console.log('✅ 密码加密完成');
    
    // 4. 更新数据库中的密码
    console.log('🔄 正在更新数据库密码...');
    const [result] = await connection.execute(
      'UPDATE sys_user SET password = ? WHERE username = ?',
      [hashedPassword, 'admin']
    );
    
    if (result.affectedRows === 0) {
      console.log('❌ 错误: 更新密码失败，没有影响任何行');
      return;
    }
    
    console.log('✅ 密码更新成功');
    
    // 5. 验证密码是否已更新
    console.log('🔍 验证密码更新结果...');
    const [updatedUsers] = await connection.execute(
      'SELECT username, password FROM sys_user WHERE username = ?',
      ['admin']
    );
    
    if (updatedUsers.length > 0) {
      const updatedUser = updatedUsers[0];
      
      // 验证新密码是否正确
      const isValid = await bcrypt.compare(plainPassword, updatedUser.password);
      
      if (isValid) {
        console.log('✅ 密码验证成功！');
        console.log('');
        console.log('🎉 密码重置完成！');
        console.log('📋 登录信息:');
        console.log(`   用户名: admin`);
        console.log(`   密码: ${plainPassword}`);
        console.log('');
        console.log('🚀 现在可以使用新密码登录系统了！');
      } else {
        console.log('❌ 密码验证失败，请重新运行脚本');
      }
    }
    
  } catch (error) {
    console.error('❌ 重置密码过程中发生错误:');
    console.error(error.message);
    
    // 提供详细的错误信息
    if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('💡 数据库连接失败，请检查:');
      console.error('   - MySQL 服务是否运行 (brew services start mysql)');
      console.error('   - 数据库用户名和密码是否正确');
      console.error('   - 数据库是否存在');
    } else if (error.code === 'ER_NO_SUCH_TABLE') {
      console.error('💡 sys_user 表不存在，请先创建数据库表结构');
    } else if (error.code === 'ECONNREFUSED') {
      console.error('💡 无法连接到数据库，请检查 MySQL 服务是否运行');
    }
    
  } finally {
    // 6. 关闭数据库连接
    if (connection) {
      await connection.end();
      console.log('');
      console.log('🔌 数据库连接已关闭');
    }
  }
}

// 运行脚本
if (require.main === module) {
  console.log('========================================');
  console.log('🔧 数据安全平台 - Admin 密码重置工具');
  console.log('========================================\n');
  
  resetAdminPassword()
    .then(() => {
      console.log('');
      console.log('========================================');
      console.log('✅ 脚本执行完成');
      console.log('========================================');
    })
    .catch((error) => {
      console.error('');
      console.error('========================================');
      console.error('❌ 脚本执行失败');
      console.error('========================================');
      process.exit(1);
    });
}

module.exports = { resetAdminPassword };