const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/', authenticate, async (req, res) => {
  try {
    let sql = `
      SELECT
        pr.Proposal_ID,
        pr.Project_ID,
        pr.Freelancer_ID,
        pr.Proposed_Budget,
        pr.Estimated_Duration,
        pr.Cover_Letter,
        pr.Status,
        pr.Submitted_Date,
        p.Title AS Project_Title,
        p.Status AS Project_Status,
        p.Client_ID,
        c.Organization_Name,
        f.Name AS Freelancer_Name,
        fn_get_freelancer_avg_rating(f.Freelancer_ID) AS Freelancer_Rating,
        fn_calculate_platform_fee(pr.Proposed_Budget) AS Estimated_Platform_Fee
      FROM PROPOSAL pr
      INNER JOIN PROJECT p ON pr.Project_ID = p.Project_ID
      INNER JOIN CLIENT c ON p.Client_ID = c.Client_ID
      INNER JOIN FREELANCER f ON pr.Freelancer_ID = f.Freelancer_ID
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'Freelancer') {
      sql += ' AND pr.Freelancer_ID = ?';
      params.push(req.user.id);
    } else if (req.user.role === 'Client') {
      sql += ' AND p.Client_ID = ?';
      params.push(req.user.id);
    }

    sql += ' ORDER BY pr.Submitted_Date DESC, pr.Proposal_ID DESC';
    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    console.error('Get proposals error:', err);
    res.status(500).json({ error: 'Failed to load proposals.' });
  }
});

router.post('/', authenticate, authorize('Freelancer'), async (req, res) => {
  try {
    const { Project_ID, Proposed_Budget, Estimated_Duration, Cover_Letter } = req.body;
    const projectId = Number(Project_ID);
    const budget = Number(Proposed_Budget);
    const duration = Number(Estimated_Duration);

    if (!projectId || !budget || budget <= 0 || !duration || duration <= 0 || !Cover_Letter) {
      return res.status(400).json({ error: 'All proposal fields must be valid and non-empty.' });
    }

    const [projRows] = await pool.query('SELECT Status FROM PROJECT WHERE Project_ID = ? LIMIT 1', [projectId]);
    if (projRows.length === 0) {
      return res.status(404).json({ error: 'Project not found.' });
    }
    if (projRows[0].Status !== 'Open') {
      return res.status(400).json({ error: 'Proposals can only be submitted to Open projects.' });
    }

    const [result] = await pool.query(
      'INSERT INTO PROPOSAL (Project_ID, Freelancer_ID, Proposed_Budget, Estimated_Duration, Cover_Letter) VALUES (?, ?, ?, ?, ?)',
      [projectId, req.user.id, budget, duration, Cover_Letter.trim()]
    );
    res.status(201).json({ message: 'Proposal submitted successfully.', Proposal_ID: result.insertId });
  } catch (err) {
    console.error('Submit proposal error:', err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'You have already submitted a proposal for this project.' });
    }
    res.status(500).json({ error: 'Could not submit proposal.' });
  }
});

router.post('/:id/hire', authenticate, authorize('Client'), async (req, res) => {
  try {
    const proposalId = Number(req.params.id);
    const [rows] = await pool.query(`
      SELECT pr.Proposal_ID, pr.Status AS Proposal_Status, p.Project_ID, p.Client_ID, p.Status AS Project_Status
      FROM PROPOSAL pr
      INNER JOIN PROJECT p ON pr.Project_ID = p.Project_ID
      WHERE pr.Proposal_ID = ?
      LIMIT 1
    `, [proposalId]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Proposal not found.' });
    }
    const record = rows[0];
    if (record.Client_ID !== req.user.id) {
      return res.status(403).json({ error: 'You can only hire freelancers for your own projects.' });
    }
    if (record.Proposal_Status !== 'Pending') {
      return res.status(400).json({ error: 'Only Pending proposals can be accepted.' });
    }
    if (record.Project_Status !== 'Open') {
      return res.status(400).json({ error: 'This project is no longer Open for hiring.' });
    }

    const [spRows] = await pool.query('CALL sp_assign_freelancer(?)', [proposalId]);
    res.status(201).json({
      message: 'Freelancer hired and assignment created.',
      Assignment_ID: spRows[0][0].Assignment_ID
    });
  } catch (err) {
    console.error('Hire error:', err);
    res.status(500).json({ error: 'Could not complete hiring.' });
  }
});

module.exports = router;
