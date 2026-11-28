import Sequelize from 'sequelize';

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    dialect: 'mysql',
    logging: false,
    // Hosted MySQL (e.g. Railway) needs SSL; set DB_SSL=false for a local MySQL server.
    dialectOptions: process.env.DB_SSL === 'false'
      ? {}
      : { ssl: { rejectUnauthorized: false } }
  }
);

export default sequelize;