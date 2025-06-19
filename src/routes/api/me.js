/**
 * send initial data to player
 */


import getMe from '../../core/me';
import { getIPFromRequest, getIPv6Subnet } from '../../utils/ip';
import { getInfoToIp } from '../../data/sql/IPInfo';
import { LoginLog, RegUser } from '../../data/sql';

export default async (req, res, next) => {
  try {
    const { user, lang } = req;
    const userdata = await getMe(user, lang);
    user.updateLogInTimestamp();
    if (!user || typeof user.id !== 'number' || !user.id) {
      return res.json(userdata);
    }

    try {
      const rawIp = getIPFromRequest(req);
      const ipSubnet = getIPv6Subnet(rawIp);
      let info = await getInfoToIp(ipSubnet);
      if (!info) {
        try {
          await getInfoToIp(ipSubnet);
        } catch {}
        info = await getInfoToIp(ipSubnet);
      }
      const country = info?.country?.toLowerCase() || 'xx';
      const lastLog = await LoginLog.findOne({
        where: { userId: user.id },
        order: [['createdAt', 'DESC']],
      });
      if (!lastLog || lastLog.country !== country) {
        await LoginLog.create({ userId: user.id, country });
        if (country !== 'xx') {
          await RegUser.update(
            { flag: country },
            { where: { id: user.id } }
          );
        }
      }
    } catch (err) {
      console.error('LoginLog error:', err);
    }

    res.json(userdata);
  } catch (error) {
    next(error);
  }
};
