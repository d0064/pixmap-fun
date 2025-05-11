import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getTopFactionsByTotal, getTopFactionsByDaily, searchFactions } from '../api/factions';

const FactionList = () => {
    const [factions, setFactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('total');

    useEffect(() => {
        loadFactions();
    }, [sortBy]);

    const loadFactions = async () => {
        try {
            setLoading(true);
            const data = sortBy === 'total' 
                ? await getTopFactionsByTotal()
                : await getTopFactionsByDaily();
            setFactions(data);
        } catch (err) {
            setError('Failed to load factions');
        } finally {
            setLoading(false);
        }
    };

    const handleSearch = async (e) => {
        e.preventDefault();
        if (!searchQuery.trim()) {
            loadFactions();
            return;
        }

        try {
            setLoading(true);
            const data = await searchFactions(searchQuery);
            setFactions(data);
        } catch (err) {
            setError('Failed to search factions');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-4xl mx-auto p-6">
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-3xl font-bold">Factions</h1>
                <Link
                    to="/factions/create"
                    className="bg-blue-500 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
                >
                    Create Faction
                </Link>
            </div>

            <div className="mb-6">
                <form onSubmit={handleSearch} className="flex gap-4">
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search factions..."
                        className="flex-1 shadow appearance-none border rounded py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                    />
                    <button
                        type="submit"
                        className="bg-gray-500 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded"
                    >
                        Search
                    </button>
                </form>
            </div>

            <div className="mb-4">
                <div className="flex gap-4">
                    <button
                        onClick={() => setSortBy('total')}
                        className={`px-4 py-2 rounded ${
                            sortBy === 'total'
                                ? 'bg-blue-500 text-white'
                                : 'bg-gray-200 text-gray-700'
                        }`}
                    >
                        Sort by Total Pixels
                    </button>
                    <button
                        onClick={() => setSortBy('daily')}
                        className={`px-4 py-2 rounded ${
                            sortBy === 'daily'
                                ? 'bg-blue-500 text-white'
                                : 'bg-gray-200 text-gray-700'
                        }`}
                    >
                        Sort by Daily Growth
                    </button>
                </div>
            </div>

            {error && <div className="text-red-500 mb-4">{error}</div>}

            {loading ? (
                <div className="text-center">Loading...</div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {factions.map((faction) => (
                        <Link
                            key={faction._id}
                            to={`/factions/${faction._id}`}
                            className="block bg-white rounded-lg shadow-md hover:shadow-lg transition-shadow"
                        >
                            <div className="p-4">
                                <div className="flex items-center mb-4">
                                    <img
                                        src={`/public/factions/flags/${faction.flag}`}
                                        alt={`${faction.name} flag`}
                                        className="w-12 h-12 rounded-full mr-4"
                                    />
                                    <div>
                                        <h3 className="font-bold text-lg">{faction.name}</h3>
                                        <p className="text-gray-600 text-sm">
                                            Leader: {faction.leader.username}
                                        </p>
                                    </div>
                                </div>
                                <p className="text-gray-700 mb-2 line-clamp-2">
                                    {faction.description}
                                </p>
                                <div className="flex justify-between text-sm text-gray-600">
                                    <span>Members: {faction.members.length}</span>
                                    <span>
                                        {sortBy === 'total'
                                            ? `Total Pixels: ${faction.totalPixels.toLocaleString()}`
                                            : `Daily Growth: ${faction.dailyPixels.toLocaleString()}`}
                                    </span>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
};

export default FactionList; 