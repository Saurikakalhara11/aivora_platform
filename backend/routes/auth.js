const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const pool = require('../config/db');
const { signToken, authenticate } = require('../middleware/auth');

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const rawPassword = String(password);

    // 1. Check Admin / Manager accounts from .env
    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const adminPass = process.env.ADMIN_PASSWORD || '';
    if (adminEmail && cleanEmail === adminEmail && rawPassword === adminPass) {
      const sessionUser = { id: 0, name: 'Platform Admin', email: adminEmail, role: 'Admin' };
      return res.json({ token: signToken(sessionUser), user: sessionUser });
    }

    const managerEmail = (process.env.MANAGER_EMAIL || '').trim().toLowerCase();
    const managerPass = process.env.MANAGER_PASSWORD || '';
    if (managerEmail && cleanEmail === managerEmail && rawPassword === managerPass) {
      const sessionUser = { id: 0, name: 'Operations Manager', email: managerEmail, role: 'Manager' };
      return res.json({ token: signToken(sessionUser), user: sessionUser });
    }

    // 2. Check CLIENT table
    const [clientRows] = await pool.query(
      'SELECT Client_ID, Organization_Name, Contact_Name, Email, Password, Address, Phone FROM CLIENT WHERE Email = ? LIMIT 1',
      [cleanEmail]
    );
    if (clientRows.length > 0) {
      const client = clientRows[0];
      const match = await bcrypt.compare(rawPassword, client.Password);
      if (!match) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const sessionUser = {
        id: client.Client_ID,
        name: client.Organization_Name,
        contact_name: client.Contact_Name,
        email: client.Email,
        role: 'Client'
      };
      return res.json({ token: signToken(sessionUser), user: sessionUser });
    }

    // 3. Check FREELANCER table
    const [freelancerRows] = await pool.query(
      'SELECT Freelancer_ID, Name, Email, Password, Bio, Hourly_Rate FROM FREELANCER WHERE Email = ? LIMIT 1',
      [cleanEmail]
    );
    if (freelancerRows.length > 0) {
      const freelancer = freelancerRows[0];
      const match = await bcrypt.compare(rawPassword, freelancer.Password);
      if (!match) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const sessionUser = {
        id: freelancer.Freelancer_ID,
        name: freelancer.Name,
        email: freelancer.Email,
        hourly_rate: freelancer.Hourly_Rate,
        role: 'Freelancer'
      };
      return res.json({ token: signToken(sessionUser), user: sessionUser });
    }

    return res.status(401).json({ error: 'Invalid email or password.' });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Unable to complete login right now.' });
  }
});

router.post('/register', async (req, res) => {
  try {
    const { role, email, password, name, org_name, cont_name, address, phone, bio, hourly_rate } = req.body;
    if (!email || !password || !role) {
      return res.status(400).json({ error: 'Please complete all required registration fields.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const hashed = await bcrypt.hash(String(password), 10);

    if (role === 'Client') {
      if (!org_name || !cont_name || !address || !phone) {
        return res.status(400).json({ error: 'Organization name, contact name, address, and phone are required.' });
      }
      const [result] = await pool.query(
        'INSERT INTO CLIENT (Organization_Name, Contact_Name, Email, Password, Address, Phone) VALUES (?, ?, ?, ?, ?, ?)',
        [org_name.trim(), cont_name.trim(), cleanEmail, hashed, address.trim(), phone.trim()]
      );
      const sessionUser = {
        id: result.insertId,
        name: org_name.trim(),
        contact_name: cont_name.trim(),
        email: cleanEmail,
        role: 'Client'
      };
      return res.status(201).json({ token: signToken(sessionUser), user: sessionUser });
    }

    if (role === 'Freelancer') {
      const rate = Number(hourly_rate);
      if (!name || !bio || !rate || rate <= 0) {
        return res.status(400).json({ error: 'Name, bio, and a valid hourly rate are required.' });
      }
      const [result] = await pool.query(
        'INSERT INTO FREELANCER (Name, Email, Password, Bio, Hourly_Rate) VALUES (?, ?, ?, ?, ?)',
        [name.trim(), cleanEmail, hashed, bio.trim(), rate]
      );
      const sessionUser = {
        id: result.insertId,
        name: name.trim(),
        email: cleanEmail,
        hourly_rate: rate,
        role: 'Freelancer'
      };
      return res.status(201).json({ token: signToken(sessionUser), user: sessionUser });
    }

    return res.status(400).json({ error: 'Invalid account role selected.' });
  } catch (err) {
    console.error('Register error:', err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    res.status(500).json({ error: 'Registration could not be completed.' });
  }
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
