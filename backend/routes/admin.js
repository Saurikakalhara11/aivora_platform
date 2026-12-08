const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/catalog', authenticate, async (req, res) => {
  try {
    const [skills] = await pool.query('SELECT * FROM AI_SKILL ORDER BY Skill_Name ASC');
    const [services] = await pool.query('SELECT * FROM AI_SERVICE ORDER BY Service_Name ASC');
    res.json({ skills, services });
  } catch (err) {
    console.error('Catalog error:', err);
    res.status(500).json({ error: 'Failed to load skill and service catalog.' });
  }
});

router.get('/overview', authenticate, authorize('Admin'), async (req, res) => {
  try {
    const [clients] = await pool.query('SELECT Client_ID, Organization_Name, Contact_Name, Email, Address, Phone, Created_At FROM CLIENT ORDER BY Client_ID ASC');
    const [freelancers] = await pool.query('SELECT Freelancer_ID, Name, Email, Bio, Hourly_Rate, Created_At FROM FREELANCER ORDER BY Freelancer_ID ASC');
    const [skills] = await pool.query('SELECT * FROM AI_SKILL ORDER BY Skill_Name ASC');
    const [services] = await pool.query('SELECT * FROM AI_SERVICE ORDER BY Service_Name ASC');
    res.json({ clients, freelancers, skills, services });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

router.post('/skills', authenticate, authorize('Admin'), async (req, res) => {
  try {
    const { Skill_Name, Description } = req.body;
    if (!Skill_Name || !Description) {
      return res.status(400).json({ error: 'Skill name and description are required.' });
    }
    const [result] = await pool.query(
      'INSERT INTO AI_SKILL (Skill_Name, Description) VALUES (?, ?)',
      [Skill_Name.trim(), Description.trim()]
    );
    res.status(201).json({ message: 'AI skill added.', Skill_ID: result.insertId });
  } catch (err) {
    console.error('Add skill error:', err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'That AI skill already exists.' });
    }
    res.status(500).json({ error: 'Could not add AI skill.' });
  }
});

router.post('/services', authenticate, authorize('Admin'), async (req, res) => {
  try {
    const { Service_Name, Description } = req.body;
    if (!Service_Name || !Description) {
      return res.status(400).json({ error: 'Service name and description are required.' });
    }
    const [result] = await pool.query(
      'INSERT INTO AI_SERVICE (Service_Name, Description) VALUES (?, ?)',
      [Service_Name.trim(), Description.trim()]
    );
    res.status(201).json({ message: 'AI service added.', AI_Service_ID: result.insertId });
  } catch (err) {
    console.error('Add service error:', err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'That AI service already exists.' });
    }
    res.status(500).json({ error: 'Could not add AI service.' });
  }
});

router.delete('/clients/:id', authenticate, authorize('Admin'), async (req, res) => {
  try {
    await pool.query('DELETE FROM CLIENT WHERE Client_ID = ?', [Number(req.params.id)]);
    res.json({ message: 'Client account removed.' });
  } catch (err) {
    console.error('Delete client error:', err);
    res.status(500).json({ error: 'Could not remove client account.' });
  }
});

router.delete('/freelancers/:id', authenticate, authorize('Admin'), async (req, res) => {
  try {
    await pool.query('DELETE FROM FREELANCER WHERE Freelancer_ID = ?', [Number(req.params.id)]);
    res.json({ message: 'Freelancer account removed.' });
  } catch (err) {
    console.error('Delete freelancer error:', err);
    res.status(500).json({ error: 'Could not remove freelancer account.' });
  }
});

module.exports = router;
