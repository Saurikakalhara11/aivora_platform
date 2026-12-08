const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const VALID_STATUSES = ['Open', 'In Progress', 'Completed', 'Cancelled'];

router.get('/', authenticate, async (req, res) => {
  try {
    const { search = '', status = 'All' } = req.query;
    let sql = 'SELECT * FROM vw_project_overview WHERE 1=1';
    const params = [];

    if (search.trim()) {
      sql += ' AND (Title LIKE ? OR Description LIKE ? OR Organization_Name LIKE ? OR Required_Skills LIKE ?)';
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }
    if (status && status !== 'All') {
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid project status filter.' });
      }
      sql += ' AND Status = ?';
      params.push(status);
    }
    sql += ' ORDER BY Posted_At DESC, Project_ID DESC';

    const [rows] = await pool.query(sql, params);
    const formatted = rows.map(r => ({
      ...r,
      Required_Skills: r.Required_Skills ? r.Required_Skills.split('||') : [],
      Requirements: r.Requirements ? r.Requirements.split('||') : []
    }));
    res.json(formatted);
  } catch (err) {
    console.error('Get projects error:', err);
    res.status(500).json({ error: 'Failed to load projects.' });
  }
});

router.post('/', authenticate, authorize('Client'), async (req, res) => {
  try {
    const { Title, Description, Budget, Deadline, skill_ids = [], requirements = [] } = req.body;
    const budgetNum = Number(Budget);
    if (!Title || !Description || !budgetNum || budgetNum <= 0 || !Deadline) {
      return res.status(400).json({ error: 'Title, description, positive budget, and deadline are required.' });
    }

    const [spRows] = await pool.query(
      'CALL sp_create_project(?, ?, ?, ?, ?)',
      [req.user.id, Title.trim(), Description.trim(), budgetNum, Deadline]
    );
    const projectId = spRows[0][0].Project_ID;

    if (Array.isArray(skill_ids)) {
      for (const sid of skill_ids) {
        if (Number(sid) > 0) {
          await pool.query(
            'INSERT IGNORE INTO PROJECT_SKILL (Project_ID, Skill_ID) VALUES (?, ?)',
            [projectId, Number(sid)]
          );
        }
      }
    }

    if (Array.isArray(requirements)) {
      for (const reqText of requirements) {
        if (String(reqText).trim()) {
          await pool.query(
            'INSERT INTO PROJECT_REQUIREMENT (Project_ID, Requirement_Desc) VALUES (?, ?)',
            [projectId, String(reqText).trim()]
          );
        }
      }
    }

    res.status(201).json({ message: 'Project posted successfully.', Project_ID: projectId });
  } catch (err) {
    console.error('Create project error:', err);
    res.status(500).json({ error: 'Could not publish project.' });
  }
});

router.patch('/:id/status', authenticate, authorize('Client'), async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const { Status } = req.body;

    if (!VALID_STATUSES.includes(Status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }

    const [rows] = await pool.query('SELECT Client_ID FROM PROJECT WHERE Project_ID = ? LIMIT 1', [projectId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Project not found.' });
    }
    if (rows[0].Client_ID !== req.user.id) {
      return res.status(403).json({ error: 'Only the project owner can update its status.' });
    }

    await pool.query('UPDATE PROJECT SET Status = ? WHERE Project_ID = ?', [Status, projectId]);
    res.json({ message: `Project status updated to ${Status}.` });
  } catch (err) {
    console.error('Update project status error:', err);
    res.status(500).json({ error: 'Could not update project status.' });
  }
});

module.exports = router;
