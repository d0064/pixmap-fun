import { MAX_CHAT_MESSAGES } from '../../core/constants';
import store from '../store';

const initialState = {
  /*
   * {
   *   cid: [
   *     name,
   *     type,
   *     lastTs,
   *   ],
   *   cid2: [
   *     name,
   *     type,
   *     lastTs,
   *     dmUserId,
   *   ],
   *   ...
   * }
   */
  channels: {},
  // [[uId, userName], [userId2, userName2],...]
  blocked: [],
  // { cid: [message1,message2,message3,...]}
  messages: {},
  // { messageId: { emoji: [{ userId, userName }, ...] } }
  reactions: {},
  // { channelId: [user1, user2, ...] } - users currently typing
  typing: {},
};

// used to give every message a unique incrementing key
let msgId = 0;

export default function chat(
  state = initialState,
  action,
) {
  switch (action.type) {
    case 's/REC_ME':
    case 's/LOGIN': {
      // making sure object keys are numbers
      const channels = {};
      const channelsJson = action.channels;
      const cids = Object.keys(channelsJson);
      for (let i = 0; i < cids.length; i += 1) {
        const cid = cids[i];
        channels[Number(cid)] = channelsJson[cid];
      }
      return {
        ...state,
        channels,
        blocked: action.blocked,
      };
    }

    case 's/LOGOUT': {
      const channels = { ...state.channels };
      const messages = { ...state.messages };
      const keys = Object.keys(channels);
      for (let i = 0; i < keys.length; i += 1) {
        const cid = keys[i];
        if (channels[cid][1] !== 0) {
          delete messages[cid];
          delete channels[cid];
        }
      }
      return {
        ...state,
        channels,
        blocked: [],
        messages,
      };
    }

    case 's/BLOCK_USER': {
      const { userId, userName } = action;
      const blocked = [
        ...state.blocked,
        [userId, userName],
      ];
      /*
       * remove DM channel if exists
       */
      const channels = { ...state.channels };
      const chanKeys = Object.keys(channels);
      for (let i = 0; i < chanKeys.length; i += 1) {
        const cid = chanKeys[i];
        if (channels[cid][1] === 1 && channels[cid][3] === userId) {
          delete channels[cid];
          return {
            ...state,
            channels,
            blocked,
          };
        }
      }
      return {
        ...state,
        blocked,
      };
    }

    case 's/UNBLOCK_USER': {
      const { userId } = action;
      const blocked = state.blocked.filter((bl) => (bl[0] !== userId));
      return {
        ...state,
        blocked,
      };
    }

    case 's/ADD_CHAT_CHANNEL': {
      const { channel } = action;
      const cid = Number(Object.keys(channel)[0]);
      if (state.channels[cid]) {
        return state;
      }
      return {
        ...state,
        channels: {
          ...state.channels,
          ...channel,
        },
      };
    }

    case 's/REMOVE_CHAT_CHANNEL': {
      const { cid } = action;
      if (!state.channels[cid]) {
        return state;
      }
      const channels = { ...state.channels };
      const messages = { ...state.messages };
      delete messages[cid];
      delete channels[cid];
      return {
        ...state,
        channels,
        messages,
      };
    }

    case 's/REC_CHAT_MESSAGE': {
      const {
        name, text, country, channel, user, factionTag, messageId,
      } = action;
      if (!state.messages[channel] || !state.channels[channel]) {
        return state;
      }
      const ts = Math.round(Date.now() / 1000);
      // Use the database messageId if provided, otherwise generate a local one
      const finalMessageId = messageId !== null ? messageId : (msgId += 1, msgId);
      const messages = {
        ...state.messages,
        [channel]: [
          ...state.messages[channel],
          [name, text, country, user, ts, factionTag, finalMessageId],
        ],
      };
      
      // Keep using MAX_CHAT_MESSAGES for new incoming messages
      if (messages[channel].length > MAX_CHAT_MESSAGES) {
        messages[channel].splice(0, 2);
      }

      /*
       * update timestamp of last message
       */
      const channelArray = [...state.channels[channel]];
      channelArray[2] = Date.now();

      return {
        ...state,
        channels: {
          ...state.channels,
          [channel]: channelArray,
        },
        messages,
      };
    }

    case 's/REC_CHAT_HISTORY': {
      const { cid, history, reactions: historyReactions = {} } = action;
      // If history is empty array, it means we're refreshing the chat
      if (history.length === 0) {
        return {
          ...state,
          messages: {
            ...state.messages,
            [cid]: [], // Clear messages for this channel
          },
          reactions: {
            ...state.reactions,
            // Clear reactions for messages in this channel
            ...Object.keys(state.reactions).reduce((acc, messageId) => {
              // Keep reactions if they're not from this channel's messages
              // (We don't have direct channel info per reaction, so we keep all for now)
              acc[messageId] = state.reactions[messageId];
              return acc;
            }, {})
          },
        };
      }
      
      // Don't modify the history - messages already have their database IDs
      // The server provides messages in format: [name, message, flag, uid, ts, factionTag, messageId]
      // Let users control their own chat history length via settings
      
      // Merge the reactions from server with existing reactions
      const reactions = { ...state.reactions };
      Object.keys(historyReactions).forEach(messageId => {
        reactions[messageId] = historyReactions[messageId];
      });
      
      return {
        ...state,
        messages: {
          ...state.messages,
          [cid]: history,
        },
        reactions,
      };
    }

    case 's/REC_CHAT_REACTION': {
      const { messageId, emoji, userId, userName, action: reactionAction } = action;
      const reactions = { ...state.reactions };
      
      if (!reactions[messageId]) {
        reactions[messageId] = {};
      }
      
      if (!reactions[messageId][emoji]) {
        reactions[messageId][emoji] = [];
      }
      
      const emojiReactions = [...reactions[messageId][emoji]];
      const existingIndex = emojiReactions.findIndex(r => r.userId === userId);
      
      if (reactionAction === 'add') {
        if (existingIndex === -1) {
          emojiReactions.push({ userId, userName });
        }
      } else if (reactionAction === 'remove') {
        if (existingIndex !== -1) {
          emojiReactions.splice(existingIndex, 1);
        }
      }
      
      if (emojiReactions.length === 0) {
        delete reactions[messageId][emoji];
        if (Object.keys(reactions[messageId]).length === 0) {
          delete reactions[messageId];
        }
      } else {
        reactions[messageId][emoji] = emojiReactions;
      }
      
      return {
        ...state,
        reactions,
      };
    }

    case 's/REC_TYPING_UPDATE': {
      const { users, channelId } = action;
      return {
        ...state,
        typing: {
          ...state.typing,
          [channelId]: users,
        },
      };
    }

    default:
      return state;
  }
}
