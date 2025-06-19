import Sequelize, { DataTypes } from 'sequelize';
import sequelize from './sequelize';
import RegUser from './RegUser';

const LoginLog = sequelize.define('LoginLog', {
  id: {
    type: DataTypes.INTEGER.UNSIGNED,
    autoIncrement: true,
    primaryKey: true,
  },
  userId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    field: 'userId',
  },
  country: {
    type: DataTypes.CHAR(2), // ISO-3166 alpha-2 code, e.g. 'UA', 'RU'
    allowNull: true,
  },
  // createdAt field: timestamp of the login
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
    field: 'createdAt',
  },
}, {
  tableName: 'LoginLogs',
  timestamps: false, // we only use createdAt, no updatedAt
  underscored: false, // fields match camelCase names
});

// Correct associations: use 'userId' as foreign key
LoginLog.belongsTo(RegUser, { foreignKey: 'userId', targetKey: 'id' });
RegUser.hasMany(LoginLog, { foreignKey: 'userId', sourceKey: 'id' });

export default LoginLog;
