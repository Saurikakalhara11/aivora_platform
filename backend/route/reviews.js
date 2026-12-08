const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        r.Review_ID,
        r.Assignment_ID,
        r.Reviewer_Role,
        r.Rating,
        r.Comment,
        r.Review_Date,
        p.Title AS Project_Title,
        c.Organization_Name,
        f.Name AS Freelancer_Name
      FROM REVIEW r
      INNER JOIN ASSIGNMENT a ON r.Assignment_ID = a.Assignment_ID
      INNER JOIN PROJECT p ON a.Project_ID = p.Project_ID
      INNER JOIN CLIENT c ON p.Client_ID = c.Client_ID
      INNER JOIN FREELANCER f ON a.Freelancer_ID = f.Freelancer_ID
      ORDER BY r.Review_Date DESC, r.Review_ID DESC
    `);
    res.json(rows);
  } catch (err) {
    console.error('Get reviews error:', err);
    res.status(500).json({ error: 'Failed to load reviews.' });
  }
});

router.post('/', authenticate, authorize('Client', 'Freelancer'), async (req, res) => {
  try {
    const assignmentId = Number(req.body.Assignment_ID);
    const rating = Number(req.body.Rating);
    const comment = String(req.body.Comment || '').trim();

    if (!assignmentId || !rating || rating < 1 || rating > 5 || !comment) {
      return res.status(400).json({ error: 'Assignment, rating (1-5), and comment are required.' });
    }

    const [rows] = await pool.query(`
      SELECT a.Assignment_ID, a.Status, a.Freelancer_ID, p.Client_ID
      FROM ASSIGNMENT a
      INNER JOIN PROJECT p ON a.Project_ID = p.Project_ID
      WHERE a.Assignment_ID = ?
      LIMIT 1
    `, [assignmentId]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Assignment not found.' });
    }
    const assignment = rows[0];

    if (assignment.Status !== 'Completed') {
      return res.status(400).json({ error: 'Reviews can only be submitted after the assignment is Completed.' });
    }

    // Verify reviewer belongs to this assignment; Reviewer_Role comes strictly from authenticated session
    if (req.user.role === 'Client' && assignment.Client_ID !== req.user.id) {
      return res.status(403).json({ error: 'You are not the client on this assignment.' });
    }
    if (req.user.role === 'Freelancer' && assignment.Freelancer_ID !== req.user.id) {
      return res.status(403).json({ error: 'You are not the freelancer on this assignment.' });
    }

    const [result] = await pool.query(
      'INSERT INTO REVIEW (Assignment_ID, Reviewer_Role, Rating, Comment) VALUES (?, ?, ?, ?)',
      [assignmentId, req.user.role, rating, comment]
    );
    res.status(201).json({ message: 'Review submitted successfully.', Review_ID: result.insertId });
  } catch (err) {
    console.error('Submit review error:', err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'You have already reviewed this assignment.' });
    }
    res.status(500).json({ error: 'Could not submit review.' });
  }
});

module.exports = router;
