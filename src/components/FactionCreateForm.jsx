import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { createFaction } from '../api/factions';

const FactionCreateForm = () => {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [flag, setFlag] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const { user } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        if (!flag) {
            setError('Please upload a faction flag');
            setLoading(false);
            return;
        }

        const formData = new FormData();
        formData.append('name', name);
        formData.append('description', description);
        formData.append('flag', flag);

        try {
            await createFaction(formData);
            navigate('/factions/my');
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 1024 * 1024) {
                setError('File size must be less than 1MB');
                return;
            }
            if (!file.type.match(/image\/(jpg|jpeg|png|gif)$/)) {
                setError('Only JPG, JPEG, PNG, and GIF files are allowed');
                return;
            }
            setFlag(file);
            setError('');
        }
    };

    return (
        <div className="max-w-md mx-auto p-6 bg-white rounded-lg shadow-md">
            <h2 className="text-2xl font-bold mb-6">Create Faction</h2>
            {error && <div className="text-red-500 mb-4">{error}</div>}
            <form onSubmit={handleSubmit}>
                <div className="mb-4">
                    <label className="block text-gray-700 text-sm font-bold mb-2" htmlFor="name">
                        Faction Name
                    </label>
                    <input
                        type="text"
                        id="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                        required
                        minLength={3}
                        maxLength={32}
                    />
                </div>
                <div className="mb-4">
                    <label className="block text-gray-700 text-sm font-bold mb-2" htmlFor="description">
                        Description
                    </label>
                    <textarea
                        id="description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                        required
                        maxLength={1000}
                        rows={4}
                    />
                </div>
                <div className="mb-4">
                    <label className="block text-gray-700 text-sm font-bold mb-2" htmlFor="flag">
                        Faction Flag
                    </label>
                    <input
                        type="file"
                        id="flag"
                        onChange={handleFileChange}
                        className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                        accept="image/jpeg,image/png,image/gif"
                        required
                    />
                </div>
                <div className="mb-4">
                    <p className="text-sm text-gray-600">
                        Requirements:
                        <ul className="list-disc pl-5 mt-2">
                            <li>At least 200,000 total pixels placed</li>
                            <li>Not currently in another faction</li>
                            <li>Flag image must be less than 1MB</li>
                        </ul>
                    </p>
                </div>
                <button
                    type="submit"
                    disabled={loading}
                    className="bg-blue-500 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded focus:outline-none focus:shadow-outline disabled:opacity-50"
                >
                    {loading ? 'Creating...' : 'Create Faction'}
                </button>
            </form>
        </div>
    );
};

export default FactionCreateForm; 