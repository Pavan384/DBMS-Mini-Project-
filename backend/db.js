// db.js
const mysql = require('mysql2/promise');
require('dotenv').config();

// MySQL connection pool create karein
const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root', 
    password: process.env.DB_PASSWORD || 'Pavan@123', // <-- Apna MySQL password yahan dalein
    database: process.env.DB_NAME || 'pms_db',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

pool.getConnection()
    .then(connection => {
        console.log('✅ Connected successfully to MySQL database!');
        connection.release();
    })
    .catch(err => {
        console.error('❌ Database connection error:', err.message);
        // Server ko exit karein agar database connect nahi ho pata
        process.exit(1); 
    });

module.exports = pool;