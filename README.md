# Aivora — AI Projects & Services Freelancing Platform

## Database Management System
- **DBMS:** MySQL 8.0 (`aivora_db`)
- **Schema File:** `database/aivora_schema.sql` (13 normalized tables matching the ER diagram, plus 2 functions, 2 triggers, 4 views, and 4 stored procedures)

## Setup Instructions

1. **Database Setup (MySQL Workbench):**
   - Open `database/aivora_schema.sql` and execute the script to create `aivora_db` and populate sample records.
2. **Backend Configuration:**
   - Navigate to `backend/` and copy `.env.example` to `.env`.
   - Set `DB_PASSWORD` to your local MySQL password and ensure `AUTH_SECRET` is configured.
3. **Run the Application:**
   ```bash
   cd backend
   npm install
   npm start
   ```
4. **Open in Browser:**
   - Visit `http://localhost:3000`.

## Test Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| Freelancer | `aisha.rahman@aivora.io` | `pass123` |
| Client / Org | `mvance@finsight.io` | `pass123` |
| Admin Staff | `admin@aivora.io` | `admin123` |
| Manager | `manager@aivora.io` | `manager123` |
