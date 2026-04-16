const { RouterOSAPI } = require('routeros-api');

const mikrotikConfig = {
  host: process.env.MIKROTIK_HOST || '192.168.88.1',
  user: process.env.MIKROTIK_USER || 'admin',
  password: process.env.MIKROTIK_PASSWORD || '',
  port: 8728
};

let connection = null;

const connectMikrotik = async () => {
  try {
    connection = new RouterOSAPI({
      host: mikrotikConfig.host,
      user: mikrotikConfig.user,
      password: mikrotikConfig.password,
      port: mikrotikConfig.port
    });

    await connection.connect();

    console.log('✅ Mikrotik connected successfully');

    return connection;
  } catch (error) {
    console.error('❌ Mikrotik connection failed:', error.message);
    connection = null; // important
  }
};

const getConnection = () => connection;

module.exports = { connectMikrotik, getConnection };