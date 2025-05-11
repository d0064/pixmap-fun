import { DataTypes } from 'sequelize';
import sequelize from './sequelize';
import Faction from './Faction';
import RegUser from './RegUser';

export const FactionInvite = sequelize.define('FactionInvite', {
  id: {
    type: DataTypes.INTEGER.UNSIGNED,
    primaryKey: true,
    autoIncrement: true
  },
  factionId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false
  },
  userId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false
  },
  invitedBy: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('pending', 'accepted', 'rejected'),
    defaultValue: 'pending'
  }
}, {
  tableName: 'FactionInvites',
  timestamps: false,
  freezeTableName: true,
  schema: null,
  syncOnAssociation: false,
  underscored: true
});

// Set up associations with explicit column names
FactionInvite.belongsTo(Faction, { 
  foreignKey: 'factionId',
  targetKey: 'id'
});

FactionInvite.belongsTo(RegUser, { 
  foreignKey: 'userId',
  targetKey: 'id',
  as: 'user'
});

FactionInvite.belongsTo(RegUser, { 
  foreignKey: 'invitedBy',
  targetKey: 'id',
  as: 'inviter'
});

export default FactionInvite;
