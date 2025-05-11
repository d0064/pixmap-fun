import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:3000/api';

export const createFaction = async (formData) => {
    const response = await axios.post(`${API_URL}/factions`, formData, {
        headers: {
            'Content-Type': 'multipart/form-data',
        },
        withCredentials: true,
    });
    return response.data;
};

export const getFaction = async (id) => {
    const response = await axios.get(`${API_URL}/factions/${id}`);
    return response.data;
};

export const getTopFactionsByTotal = async () => {
    const response = await axios.get(`${API_URL}/factions/top`);
    return response.data;
};

export const getTopFactionsByDaily = async () => {
    const response = await axios.get(`${API_URL}/factions/top/daily`);
    return response.data;
};

export const searchFactions = async (query) => {
    const response = await axios.get(`${API_URL}/factions/search/${query}`);
    return response.data;
};

export const inviteUser = async (factionId, username) => {
    const response = await axios.post(
        `${API_URL}/factions/${factionId}/invite`,
        { username },
        { withCredentials: true }
    );
    return response.data;
};

export const acceptInvite = async (inviteId, status) => {
    const response = await axios.post(
        `${API_URL}/factions/invites/${inviteId}`,
        { status },
        { withCredentials: true }
    );
    return response.data;
};

export const kickMember = async (factionId, userId) => {
    const response = await axios.post(
        `${API_URL}/factions/${factionId}/kick`,
        { userId },
        { withCredentials: true }
    );
    return response.data;
};

export const transferLeadership = async (factionId, userId) => {
    const response = await axios.post(
        `${API_URL}/factions/${factionId}/transfer`,
        { userId },
        { withCredentials: true }
    );
    return response.data;
};

export const updateFaction = async (factionId, formData) => {
    const response = await axios.put(
        `${API_URL}/factions/${factionId}`,
        formData,
        {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
            withCredentials: true,
        }
    );
    return response.data;
}; 