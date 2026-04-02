// server.js
const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
require('dotenv').config(); 

// Assume db.js is correctly set up for your database connection
const db = require('./db'); 
const app = express();
const PORT = process.env.PORT || 3000;
const SALT_ROUNDS = 10; 

// Middleware
app.use(express.json()); 
app.use(express.urlencoded({ extended: true }));

// DIRECTORY FIX: '..' add kiya gaya hai
app.use(express.static(path.join(__dirname, '..', 'public'))); 

// ROOT ROUTE REDIRECT 
app.get('/', (req, res) => {
    res.redirect('/login.html'); 
});

// =================================================================
//                    ADMIN SETUP TOOL (EK BAAR USE KAREN) ⚠️
//                    (Is line ko ab hamesha COMMENT rakhen)
// =================================================================

async function updateAdminCredentials() {
    console.log(`\n\n--- Running Admin Setup Tool ---`);
    
    const newAdminName = 'Pavan Admin'; 
    const newAdminEmail = 'pavan@gmail.com'; 
    const newAdminPassword = '654321';
    const ADMIN_ROLE = 'admin';

    try {
        const hashedPassword = await bcrypt.hash(newAdminPassword, SALT_ROUNDS);
        
        const [existingUser] = await db.query(
            `SELECT user_id FROM users WHERE email = ?`,
            [newAdminEmail]
        );

        if (existingUser.length > 0) {
            const [result] = await db.query(
                `UPDATE users 
                 SET password = ?, role = ?
                 WHERE email = ?`,
                [hashedPassword, ADMIN_ROLE, newAdminEmail]
            );
            
            if (result.affectedRows > 0) {
                 console.log(`\n✅ SUCCESS: Existing user (${newAdminEmail}) promoted to Admin and password reset!`);
            } else {
                 console.log(`\n⚠️ WARNING: User (${newAdminEmail}) found but no update was necessary.`);
            }

        } else {
            const [result] = await db.query(
                `INSERT INTO users (name, email, password, role) 
                 VALUES (?, ?, ?, ?)`,
                [newAdminName, newAdminEmail, hashedPassword, ADMIN_ROLE]
            );
            
            if (result.insertId) {
                console.log(`\n✅ SUCCESS: New Admin Account created!`);
            }
        }
        
        console.log(`   Username (Email): ${newAdminEmail}`);
        console.log(`   Password: ${newAdminPassword}`);
        console.log(`\n⚠️  AB IS 'updateAdminCredentials()' LINE KO HATA DEIN (YA COMMENT KAR DEIN) AUR SERVER RESTART KAREIN.`);
    } catch (error) {
        console.error('\n❌ ERROR during Admin Setup:', error.message);
    }
    console.log(`\n--- Admin Setup Tool Finished ---\n`);
}

// updateAdminCredentials(); // ⬅️ इसे कमेंट कर दिया गया है ताकि बार-बार न चले।

// =================================================================
//                    API ENDPOINTS
// =================================================================

// 1. REGISTRATION API: POST /api/register
app.post('/api/register', async (req, res) => {
    const { name, email, password, role = 'user' } = req.body; // Added optional 'role' for admin
    
    if (!name || !email || !password) {
        return res.status(400).json({ success: false, message: 'Please provide name, email, and password.' });
    }

    try {
        const [existingUser] = await db.query('SELECT user_id FROM users WHERE email = ?', [email]);
        if (existingUser.length > 0) {
            return res.status(409).json({ success: false, message: 'Email already registered.' });
        }

        const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

        const [result] = await db.query(
            'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
            [name, email, hashedPassword, role]
        );

        res.status(201).json({ 
            success: true, 
            message: 'Registration successful! You can now log in.', 
            userId: result.insertId 
        });

    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ success: false, message: 'Server error during registration.' });
    }
});


// 2. LOGIN API: POST /api/login
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;

    try {
        const [users] = await db.query(
            'SELECT user_id, name, email, password, role FROM users WHERE email = ? OR name = ?', 
            [username, username]
        );

        const user = users[0];

        if (!user) {
            return res.status(401).json({ success: false, message: 'Invalid credentials or user not found.' });
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            console.warn(`Login attempt failed for user: ${user.email}. Password hash mismatch.`);
            return res.status(401).json({ success: false, message: 'Invalid credentials or incorrect password.' });
        }
        
        res.status(200).json({
            success: true,
            role: user.role,
            name: user.name,
            email: user.email,
            user_id: user.user_id 
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ success: false, message: 'Server error during login.' });
    }
});


// 3. TRANSACTION ADD API: POST /api/transactions
app.post('/api/transactions', async (req, res) => {
    const { user_id, type, description, category, amount, date } = req.body;
    
    if (!user_id || !type || !description || !category || amount === undefined || !date) {
        return res.status(400).json({ success: false, message: 'Missing required transaction fields including user_id.' });
    }

    try {
        const [result] = await db.query(
            'INSERT INTO transactions (user_id, type, description, category, amount, date) VALUES (?, ?, ?, ?, ?, ?)',
            [user_id, type, description, category, amount, date]
        );

        res.status(201).json({
            success: true,
            message: 'Transaction recorded successfully.',
            transactionId: result.insertId
        });

    } catch (error) {
        console.error('Transaction add error:', error);
        res.status(500).json({ success: false, message: 'Server error saving transaction.' });
    }
});


// 4. FETCH TRANSACTIONS API (USER SPECIFIC): GET /api/transactions/:userId
app.get('/api/transactions/:userId', async (req, res) => {
    const userId = req.params.userId; 

    try {
        if (!userId) {
             return res.status(400).json({ success: false, message: 'User ID is required.' });
        }
        
        const [transactions] = await db.query(
            'SELECT * FROM transactions WHERE user_id = ? ORDER BY date DESC, transaction_id DESC', 
            [userId]
        );

        res.status(200).json({
            success: true,
            transactions: transactions,
            message: `Fetched ${transactions.length} transactions.`
        });

    } catch (error) {
        console.error('Fetch transactions error:', error);
        res.status(500).json({ success: false, message: 'Server error fetching data.' });
    }
});


// 4a. ADMIN FETCH ALL TRANSACTIONS API: GET /api/transactions/all
app.get('/api/transactions/all', async (req, res) => {
    try {
        const [transactions] = await db.query(
            `SELECT 
                t.*, 
                u.name AS user_name, 
                u.email AS user_email
             FROM transactions t
             JOIN users u ON t.user_id = u.user_id
             ORDER BY t.date DESC, t.transaction_id DESC`
        );

        res.status(200).json({
            success: true,
            transactions: transactions,
            message: `Fetched all ${transactions.length} transactions for Admin.`
        });

    } catch (error) {
        console.error('Admin fetch all transactions error:', error);
        res.status(500).json({ success: false, message: 'Server error fetching all data for admin.' });
    }
});


// 5. TRANSACTION EDIT API: PUT /api/transactions/:transactionId
app.put('/api/transactions/:transactionId', async (req, res) => {
    const transactionId = req.params.transactionId;
    const { user_id, type, description, category, amount, date } = req.body;

    if (!transactionId || !user_id || !type || !description || !category || amount === undefined || !date) {
        return res.status(400).json({ success: false, message: 'Missing required fields for update.' });
    }
    
    try {
        const [result] = await db.query(
            `UPDATE transactions 
             SET type = ?, description = ?, category = ?, amount = ?, date = ?
             WHERE transaction_id = ? AND user_id = ?`,
            [type, description, category, amount, date, transactionId, user_id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Transaction not found or unauthorized.' });
        }

        res.status(200).json({
            success: true,
            message: 'Transaction updated successfully.'
        });

    } catch (error) {
        console.error('Transaction update error:', error);
        res.status(500).json({ success: false, message: 'Server error updating transaction.' });
    }
});


// 6. TRANSACTION DELETE API: DELETE /api/transactions/:transactionId
app.delete('/api/transactions/:transactionId', async (req, res) => {
    const transactionId = req.params.transactionId;
    const { user_id } = req.body; 

    if (!transactionId || !user_id) {
        return res.status(400).json({ success: false, message: 'Transaction ID and User ID are required for deletion.' });
    }

    try {
        const [result] = await db.query(
            'DELETE FROM transactions WHERE transaction_id = ? AND user_id = ?',
            [transactionId, user_id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Transaction not found or unauthorized.' });
        }

        res.status(200).json({
            success: true,
            message: 'Transaction deleted successfully.'
        });

    } catch (error) {
        console.error('Transaction delete error:', error);
        res.status(500).json({ success: false, message: 'Server error deleting transaction.' });
    }
});


// 7. SET BUDGET API: POST /api/budgets/set
app.post('/api/budgets/set', async (req, res) => {
    const { user_id, period, category, amount } = req.body; 

    if (!user_id || !period || !category || !amount) {
        return res.status(400).json({ success: false, message: 'Missing budget fields.' });
    }

    try {
        const [existingBudget] = await db.query(
            'SELECT budget_id FROM budgets WHERE user_id = ? AND period = ? AND category = ?', 
            [user_id, period, category]
        );
        
        let query;
        let message;

        if (existingBudget.length > 0) {
            query = 'UPDATE budgets SET amount = ? WHERE budget_id = ?';
            await db.query(query, [amount, existingBudget[0].budget_id]);
            message = 'Budget updated successfully.';
        } else {
            query = 'INSERT INTO budgets (user_id, period, category, amount) VALUES (?, ?, ?, ?)';
            await db.query(query, [user_id, period, category, amount]);
            message = 'Budget set successfully.';
        }

        res.status(201).json({
            success: true,
            message: message
        });

    } catch (error) {
        console.error('Set budget error:', error);
        res.status(500).json({ success: false, message: 'Server error setting budget.' });
    }
});


// =================================================================
//                    SECTION 8: ADMIN MANAGEMENT APIs (NEW) 🚀
// =================================================================

// 8a. GET ALL USERS (Admin Read)
app.get('/api/admin/users', async (req, res) => {
    try {
        // NOTE: Production में, यहाँ Admin role की जाँच होनी चाहिए।
        // अभी हम मान रहे हैं कि यह endpoint सिर्फ Admin dashboard से ही कॉल हो रहा है।
        const [users] = await db.query(
            'SELECT user_id, name, email, role FROM users ORDER BY user_id ASC'
        );

        res.status(200).json({
            success: true,
            users: users,
            message: `Fetched ${users.length} registered users.`
        });

    } catch (error) {
        console.error('Admin fetch all users error:', error);
        res.status(500).json({ success: false, message: 'Server error fetching user list.' });
    }
});

// 8b. UPDATE USER (Admin Update)
app.put('/api/admin/users/:userId', async (req, res) => {
    const userId = req.params.userId;
    const { name, role } = req.body;

    if (!name || !role) {
        return res.status(400).json({ success: false, message: 'Name and Role are required for update.' });
    }

    try {
        const [result] = await db.query(
            'UPDATE users SET name = ?, role = ? WHERE user_id = ?',
            [name, role, userId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        res.status(200).json({
            success: true,
            message: `User ID ${userId} updated successfully.`
        });

    } catch (error) {
        console.error('Admin update user error:', error);
        res.status(500).json({ success: false, message: 'Server error updating user.' });
    }
});

// 8c. DELETE USER (Admin Delete)
app.delete('/api/admin/users/:userId', async (req, res) => {
    const userId = req.params.userId;

    try {
        // Note: CASCADE DELETE set होने पर, transactions भी डिलीट हो जाएंगे।
        // अगर CASCADE DELETE set नहीं है, तो पहले transactions को डिलीट करना होगा।
        
        // 1. User के सभी Budgets को डिलीट करें
        await db.query('DELETE FROM budgets WHERE user_id = ?', [userId]);

        // 2. User के सभी Transactions को डिलीट करें
        await db.query('DELETE FROM transactions WHERE user_id = ?', [userId]);

        // 3. User को डिलीट करें
        const [result] = await db.query(
            'DELETE FROM users WHERE user_id = ?',
            [userId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        res.status(200).json({
            success: true,
            message: `User ID ${userId} and all related data deleted successfully.`
        });

    } catch (error) {
        console.error('Admin delete user error:', error);
        res.status(500).json({ success: false, message: 'Server error deleting user.' });
    }
});


// =================================================================
//                    SERVER START
// =================================================================
app.listen(PORT, () => {
    console.log(`🚀 Server is running on http://localhost:${PORT}`);
    console.log(`🌐 Frontend available at http://localhost:${PORT}/login.html`);
});