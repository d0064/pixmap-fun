import { DataTypes } from 'sequelize';
import sequelize from './sequelize';
import RegUser from './RegUser';

export const Faction = sequelize.define('Faction', {
  id: {
    type: DataTypes.INTEGER.UNSIGNED,
    primaryKey: true,
    autoIncrement: true
  },
  name: {
    type: DataTypes.STRING(32),
    allowNull: false,
    unique: true
  },
  description: {
    type: DataTypes.STRING(200),
    allowNull: true
  },
  totalPixels: {
    type: DataTypes.BIGINT.UNSIGNED,
    defaultValue: 0
  },
  leaderId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false
  }
}, {
  tableName: 'Factions',
  timestamps: false,
  freezeTableName: true,
  schema: null,
  syncOnAssociation: false
});

// Set up associations
Faction.belongsTo(RegUser, { foreignKey: 'leaderId', as: 'leader' });
Faction.hasMany(RegUser, { foreignKey: 'factionId', as: 'members' });

export default Faction;
