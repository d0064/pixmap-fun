import { DataTypes } from 'sequelize';
import sequelize from '../sequelize';

const ScheduledAction = sequelize.define('ScheduledAction', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  action_type: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  canvas_id: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  ulcoor: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  brcoor: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  scheduled_date: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  scheduled_time: {
    type: DataTypes.TIME,
    allowNull: false
  },
  action_data: {
    type: DataTypes.JSON,
    allowNull: true
  },
  created_by: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  created_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  executed_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  status: {
    type: DataTypes.STRING(20),
    defaultValue: 'pending'
  }
}, {
  tableName: 'scheduled_actions',
  timestamps: false
});

export default ScheduledAction; 