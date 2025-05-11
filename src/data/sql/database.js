import mysql from 'mysql2/promise';

const pool = mysql.createPool({
    host: 'localhost',
    user: 'pterodactyl',
    password: 'yourPassword',
    database: 'panel',
});

export const query = async (sql, params = []) => {
    const [results] = await pool.execute(sql, params);
    return results;
};

export const getUserIdByName = async (name) => {
    const result = await query('SELECT id FROM Users WHERE name LIKE ?', [`%${name}%`]);
    return result.length ? result[0].id : null;
};

export const close = async () => {
    await pool.end();
};
