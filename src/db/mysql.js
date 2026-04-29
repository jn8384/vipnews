const mysql = require("mysql2/promise");
const { mysql: mysqlConfig } = require("../config");

const pool = mysql.createPool({
  host: mysqlConfig.host,
  port: mysqlConfig.port,
  user: mysqlConfig.user,
  password: mysqlConfig.password,
  database: mysqlConfig.database,
  connectionLimit: mysqlConfig.connectionLimit,
  waitForConnections: true,
  charset: "utf8mb4",
  timezone: "Z",
});

async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function ping() {
  await query("SELECT 1");
}

module.exports = {
  query,
  ping,
  pool,
};
