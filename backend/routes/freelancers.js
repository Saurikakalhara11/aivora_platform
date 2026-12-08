const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/', authenticate, async (req, res) => {
  try {
    const { skill = '', search = '' } = req.query;
    if (skill.trim()) {
      const [spRows] = await pool.query('CALL sp_get_freelancers_by_skill(?)', [skill.trim()]);
      return res.json(spRows[0]);
    }

    let sql = `
      SELECT
        f.Freelancer_ID,
        f.Name,
        f.Email,
        f.Bio,
        f.Hourly_Rate,
        fn_get_freelancer_avg_rating(f.Freelancer_ID) AS Avg_Rating,
        GROUP_CONCAT(DISTINCT s.Skill_Name SEPARATOR '||') AS Skills,
        GROUP_CONCAT(DISTINCT s.Skill_ID SEPARATOR ',') AS Skill_IDs
      FROM FREELANCER f
      LEFT JOIN FREELANCER_SKILL fs ON f.Freelancer_ID = fs.Freelancer_ID
      LEFT JOIN AI_SKILL s ON fs.Skill_ID = s.Skill_ID
      WHERE 1=1
    `;
    const params = [];
    if (search.trim()) {
      sql += ' AND (f.Name LIKE ? OR f.Bio LIKE ? OR s.Skill_Name LIKE ?)';
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }
    sql += ' GROUP BY f.Freelancer_ID, f.Name, f.Email, f.Bio, f.Hourly_Rate ORDER BY Avg_Rating DESC, f.Freelancer_ID ASC';

    const [rows] = await pool.query(sql, params);
    const formatted = rows.map(r => ({
      ...r,
      Skills: r.Skills ? r.Skills.split('||') : [],
      Skill_IDs: r.Skill_IDs ? r.Skill_IDs.split(',').map(Number) : []
    }));
    res.json(formatted);
  } catch (err) {
    console.error('Get freelancers error:', err);
    res.status(500).json({ error: 'Failed to load freelancers.' });
  }
});

router.get('/services', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        fs.Freelancer_Service_ID,
        fs.Freelancer_ID,
        fs.AI_Service_ID,
        fs.Service_Fee,
        s.Service_Name,
        s.Description,
        f.Name AS Freelancer_Name,
        fn_get_freelancer_avg_rating(f.Freelancer_ID) AS Freelancer_Rating
      FROM FREELANCER_SERVICE fs
      INNER JOIN AI_SERVICE s ON fs.AI_Service_ID = s.AI_Service_ID
      INNER JOIN FREELANCER f ON fs.Freelancer_ID = f.Freelancer_ID
      ORDER BY fs.Freelancer_Service_ID DESC
    `);
    res.json(rows);
  } catch (err) {
    console.error('Get services error:', err);
    res.status(500).json({ error: 'Failed to load freelancer services.' });
  }
});

router.post('/skills', authenticate, authorize('Freelancer'), async (req, res) => {
  try {
    const skillId = Number(req.body.Skill_ID);
    if (!skillId) {
      return res.status(400).json({ error: 'Please select a valid skill.' });
    }
    await pool.query(
      'INSERT INTO FREELANCER_SKILL (Freelancer_ID, Skill_ID) VALUES (?, ?)',
      [req.user.id, skillId]
    );
    res.status(201).json({ message: 'Skill added to your profile.' });
  } catch (err) {
    console.error('Add freelancer skill error:', err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'This skill is already on your profile.' });
    }
    res.status(500).json({ error: 'Could not add skill.' });
  }
});

router.post('/services', authenticate, authorize('Freelancer'), async (req, res) => {
  try {
    const serviceId = Number(req.body.AI_Service_ID);
    const fee = Number(req.body.Service_Fee);
    if (!serviceId || !fee || fee <= 0) {
      return res.status(400).json({ error: 'Select an AI service and enter a valid positive fee.' });
    }
    const [result] = await pool.query(
      'INSERT INTO FREELANCER_SERVICE (Freelancer_ID, AI_Service_ID, Service_Fee) VALUES (?, ?, ?)',
      [req.user.id, serviceId, fee]
    );
    res.status(201).json({ message: 'Service offering added.', Freelancer_Service_ID: result.insertId });
  } catch (err) {
    console.error('Add freelancer service error:', err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'You already offer this AI service.' });
    }
    res.status(500).json({ error: 'Could not add service offering.' });
  }
});

module.exports = router;
