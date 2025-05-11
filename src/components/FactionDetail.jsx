import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
    getFaction,
    inviteUser,
    kickMember,
    transferLeadership,
    updateFaction
} from '../api/factions';

const FactionDetail = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();
    const [faction, setFaction] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [inviteUsername, setInviteUsername] = useState('');
    const [transferUsername, setTransferUsername] = useState('');
    const [isEditing, setIsEditing] = useState(false);
    const [editForm, setEditForm] = useState({
        name: '',
        description: '',
        flag: null
    });

    useEffect(() => {
        loadFaction();
    }, [id]);

    const loadFaction = async () => {
        try {
            setLoading(true);
            const data = await getFaction(id);
            setFaction(data);
            setEditForm({
                name: data.name,
                description: data.description,
                flag: null
            });
        } catch (err) {
            setError('Failed to load faction');
        } finally {
            setLoading(false);
        }
    };

    const handleInvite = async (e) => {
        e.preventDefault();
        try {
            await inviteUser(id, inviteUsername);
            setInviteUsername('');
            loadFaction();
        } catch (err) {
            setError(err.message);
        }
    };

    const handleKick = async (memberId) => {
        if (!window.confirm('Are you sure you want to kick this member?')) return;
        try {
            await kickMember(id, memberId);
            loadFaction();
        } catch (err) {
            setError(err.message);
        }
    };

    const handleTransfer = async (e) => {
        e.preventDefault();
        if (!window.confirm('Are you sure you want to transfer leadership?')) return;
        try {
            await transferLeadership(id, transferUsername);
            setTransferUsername('');
            loadFaction();
        } catch (err) {
            setError(err.message);
        }
    };

    const handleUpdate = async (e) => {
        e.preventDefault();
        try {
            const formData = new FormData();
            formData.append('name', editForm.name);
            formData.append('description', editForm.description);
            if (editForm.flag) {
                formData.append('flag', editForm.flag);
            }

            await updateFaction(id, formData);
            setIsEditing(false);
            loadFaction();
        } catch (err) {
            setError(err.message);
        }
    };

    if (loading) return <div className="text-center">Loading...</div>;
    if (!faction) return <div className="text-center">Faction not found</div>;

    const isLeader = user && faction.leader._id === user.id;

    return (
        <div className="max-w-4xl mx-auto p-6">
            <div className="bg-white rounded-lg shadow-md p-6">
                {error && <div className="text-red-500 mb-4">{error}</div>}

                <div className="flex items-center mb-6">
                    <img
                        src={`/public/factions/flags/${faction.flag}`}
                        alt={`${faction.name} flag`}
                        className="w-24 h-24 rounded-full mr-6"
                    />
                    <div>
                        <h1 className="text-3xl font-bold">{faction.name}</h1>
                        <p className="text-gray-600">Leader: {faction.leader.username}</p>
                    </div>
                </div>

                {isEditing ? (
                    <form onSubmit={handleUpdate} className="mb-6">
                        <div className="mb-4">
                            <label className="block text-gray-700 text-sm font-bold mb-2">
                                Name
                            </label>
                            <input
                                type="text"
                                value={editForm.name}
                                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                            />
                        </div>
                        <div className="mb-4">
                            <label className="block text-gray-700 text-sm font-bold mb-2">
                                Description
                            </label>
                            <textarea
                                value={editForm.description}
                                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                                rows={4}
                            />
                        </div>
                        <div className="mb-4">
                            <label className="block text-gray-700 text-sm font-bold mb-2">
                                Flag
                            </label>
                            <input
                                type="file"
                                onChange={(e) => setEditForm({ ...editForm, flag: e.target.files[0] })}
                                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                                accept="image/jpeg,image/png,image/gif"
                            />
                        </div>
                        <div className="flex gap-4">
                            <button
                                type="submit"
                                className="bg-blue-500 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
                            >
                                Save Changes
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsEditing(false)}
                                className="bg-gray-500 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded"
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="mb-6">
                        <p className="text-gray-700 mb-4">{faction.description}</p>
                        <div className="flex gap-4 text-sm text-gray-600">
                            <span>Members: {faction.members.length}</span>
                            <span>Total Pixels: {faction.totalPixels.toLocaleString()}</span>
                            <span>Daily Growth: {faction.dailyPixels.toLocaleString()}</span>
                        </div>
                        {isLeader && (
                            <button
                                onClick={() => setIsEditing(true)}
                                className="mt-4 bg-blue-500 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
                            >
                                Edit Faction
                            </button>
                        )}
                    </div>
                )}

                {isLeader && (
                    <div className="mb-6">
                        <h2 className="text-xl font-bold mb-4">Faction Management</h2>
                        <form onSubmit={handleInvite} className="mb-4">
                            <div className="flex gap-4">
                                <input
                                    type="text"
                                    value={inviteUsername}
                                    onChange={(e) => setInviteUsername(e.target.value)}
                                    placeholder="Username to invite"
                                    className="flex-1 shadow appearance-none border rounded py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                                />
                                <button
                                    type="submit"
                                    className="bg-green-500 hover:bg-green-700 text-white font-bold py-2 px-4 rounded"
                                >
                                    Invite
                                </button>
                            </div>
                        </form>

                        <form onSubmit={handleTransfer} className="mb-4">
                            <div className="flex gap-4">
                                <input
                                    type="text"
                                    value={transferUsername}
                                    onChange={(e) => setTransferUsername(e.target.value)}
                                    placeholder="Username to transfer leadership to"
                                    className="flex-1 shadow appearance-none border rounded py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                                />
                                <button
                                    type="submit"
                                    className="bg-yellow-500 hover:bg-yellow-700 text-white font-bold py-2 px-4 rounded"
                                >
                                    Transfer Leadership
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                <div>
                    <h2 className="text-xl font-bold mb-4">Members</h2>
                    <div className="space-y-4">
                        {faction.members.map((member) => (
                            <div
                                key={member.user._id}
                                className="flex items-center justify-between p-4 bg-gray-50 rounded"
                            >
                                <div>
                                    <p className="font-bold">{member.user.username}</p>
                                    <p className="text-sm text-gray-600">
                                        Pixels: {member.totalPixels.toLocaleString()}
                                    </p>
                                </div>
                                {isLeader && member.user._id !== faction.leader._id && (
                                    <button
                                        onClick={() => handleKick(member.user.username)}
                                        className="bg-red-500 hover:bg-red-700 text-white font-bold py-2 px-4 rounded"
                                    >
                                        Kick
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default FactionDetail; 