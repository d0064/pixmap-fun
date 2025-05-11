const mongoose = require('mongoose');

const factionSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        minlength: 3,
        maxlength: 32
    },
    description: {
        type: String,
        required: true,
        maxlength: 1000
    },
    flag: {
        type: String,
        required: true
    },
    leader: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    members: [{
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        },
        joinedAt: {
            type: Date,
            default: Date.now
        },
        totalPixels: {
            type: Number,
            default: 0
        }
    }],
    invites: [{
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        },
        invitedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        },
        createdAt: {
            type: Date,
            default: Date.now
        }
    }],
    totalPixels: {
        type: Number,
        default: 0
    },
    dailyPixels: {
        type: Number,
        default: 0
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

// Indexes for faster queries
factionSchema.index({ name: 1 });
factionSchema.index({ totalPixels: -1 });
factionSchema.index({ dailyPixels: -1 });
factionSchema.index({ 'members.user': 1 });

// Methods
factionSchema.methods.addMember = async function(userId) {
    if (this.members.some(m => m.user.toString() === userId.toString())) {
        throw new Error('User is already a member');
    }
    this.members.push({ user: userId });
    await this.save();
};

factionSchema.methods.removeMember = async function(userId) {
    this.members = this.members.filter(m => m.user.toString() !== userId.toString());
    await this.save();
};

factionSchema.methods.addInvite = async function(userId, invitedBy) {
    if (this.invites.some(i => i.user.toString() === userId.toString())) {
        throw new Error('User already has a pending invite');
    }
    this.invites.push({ user: userId, invitedBy });
    await this.save();
};

factionSchema.methods.removeInvite = async function(userId) {
    this.invites = this.invites.filter(i => i.user.toString() !== userId.toString());
    await this.save();
};

factionSchema.methods.updateTotalPixels = async function() {
    const total = this.members.reduce((sum, member) => sum + member.totalPixels, 0);
    this.totalPixels = total;
    await this.save();
};

factionSchema.methods.updateDailyPixels = async function() {
    const daily = this.members.reduce((sum, member) => sum + member.dailyPixels, 0);
    this.dailyPixels = daily;
    await this.save();
};

const Faction = mongoose.model('Faction', factionSchema);

module.exports = Faction; 