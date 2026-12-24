import 'dotenv/config';
import { DataSource } from 'typeorm';
import {databaseSecurity} from '../config/database-security';

export default new DataSource({
  type: 'mysql',
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  username: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'reading_app_db',
  entities: [__dirname + '/../**/*.entity{.ts,.js}'],
  migrations: [__dirname + '/migrations/*{.ts,.js}'],
  ...databaseSecurity(process.env.DB_HOST||'localhost',process.env.APP_ENV,process.env.DB_TLS_CA),
  timezone: "Z", dateStrings: ["DATE"], synchronize: false,
});
