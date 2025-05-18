import Whitelist from './Whitelist';
import RegUser from './RegUser';
import Channel from './Channel';
import UserChannel from './UserChannel';
import Message from './Message';
import UserBlock from './UserBlock';
import IPInfo from './IPInfo';
import Faction from './Faction';
import FactionInvite from './FactionInvite';
import FactionMember from './FactionMember';
import ScheduledAction from './models/ScheduledAction';

/*
 * User Channel access
 */
RegUser.belongsToMany(Channel, {
  as: 'channel',
  through: UserChannel,
});
Channel.belongsToMany(RegUser, {
  as: 'user',
  through: UserChannel,
});

/*
 * User blocks of other user
 *
 * uid: User that blocks
 * buid: User that is blocked
 */
RegUser.belongsToMany(RegUser, {
  as: 'blocked',
  through: UserBlock,
  foreignKey: 'uid',
});
RegUser.belongsToMany(RegUser, {
  as: 'blockedBy',
  through: UserBlock,
  foreignKey: 'buid',
});

/*
 * Faction relationships
 */
RegUser.belongsToMany(Faction, { through: FactionMember });
Faction.belongsToMany(RegUser, { through: FactionMember });

FactionInvite.belongsTo(RegUser);

export {
  Whitelist,
  RegUser,
  Channel,
  UserChannel,
  Message,
  UserBlock,
  IPInfo,
  Faction,
  FactionInvite,
  FactionMember,
  ScheduledAction
};
