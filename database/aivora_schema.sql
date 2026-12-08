
CREATE DATABASE aivora_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE aivora_db;


CREATE TABLE CLIENT (
    Client_ID INT AUTO_INCREMENT PRIMARY KEY,
    Organization_Name VARCHAR(120) NOT NULL,
    Contact_Name VARCHAR(100) NOT NULL,
    Email VARCHAR(120) NOT NULL UNIQUE,
    Password VARCHAR(255) NOT NULL,
    Address VARCHAR(200) NOT NULL,
    Phone VARCHAR(30) NOT NULL,
    Created_At TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE FREELANCER (
    Freelancer_ID INT AUTO_INCREMENT PRIMARY KEY,
    Name VARCHAR(100) NOT NULL,
    Email VARCHAR(120) NOT NULL UNIQUE,
    Password VARCHAR(255) NOT NULL,
    Bio TEXT NOT NULL,
    Hourly_Rate DECIMAL(8,2) NOT NULL CHECK (Hourly_Rate > 0),
    Created_At TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE AI_SKILL (
    Skill_ID INT AUTO_INCREMENT PRIMARY KEY,
    Skill_Name VARCHAR(100) NOT NULL UNIQUE,
    Description VARCHAR(255) NOT NULL
);

CREATE TABLE FREELANCER_SKILL (
    Freelancer_ID INT NOT NULL,
    Skill_ID INT NOT NULL,
    PRIMARY KEY (Freelancer_ID, Skill_ID),
    CONSTRAINT fk_fs_freelancer FOREIGN KEY (Freelancer_ID) REFERENCES FREELANCER(Freelancer_ID) ON DELETE CASCADE,
    CONSTRAINT fk_fs_skill FOREIGN KEY (Skill_ID) REFERENCES AI_SKILL(Skill_ID) ON DELETE CASCADE
);

CREATE TABLE AI_SERVICE (
    AI_Service_ID INT AUTO_INCREMENT PRIMARY KEY,
    Service_Name VARCHAR(150) NOT NULL UNIQUE,
    Description TEXT NOT NULL
);

CREATE TABLE FREELANCER_SERVICE (
    Freelancer_Service_ID INT AUTO_INCREMENT PRIMARY KEY,
    Freelancer_ID INT NOT NULL,
    AI_Service_ID INT NOT NULL,
    Service_Fee DECIMAL(10,2) NOT NULL CHECK (Service_Fee > 0),
    CONSTRAINT fk_fserv_freelancer FOREIGN KEY (Freelancer_ID) REFERENCES FREELANCER(Freelancer_ID) ON DELETE CASCADE,
    CONSTRAINT fk_fserv_service FOREIGN KEY (AI_Service_ID) REFERENCES AI_SERVICE(AI_Service_ID) ON DELETE CASCADE,
    UNIQUE KEY uq_freelancer_service (Freelancer_ID, AI_Service_ID)
);

CREATE TABLE PROJECT (
    Project_ID INT AUTO_INCREMENT PRIMARY KEY,
    Client_ID INT NOT NULL,
    Title VARCHAR(180) NOT NULL,
    Description TEXT NOT NULL,
    Budget DECIMAL(10,2) NOT NULL CHECK (Budget > 0),
    Deadline DATE NOT NULL,
    Status ENUM('Open', 'In Progress', 'Completed', 'Cancelled') DEFAULT 'Open',
    Posted_At TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_project_client FOREIGN KEY (Client_ID) REFERENCES CLIENT(Client_ID) ON DELETE CASCADE
);

CREATE TABLE PROJECT_REQUIREMENT (
    Requirement_ID INT AUTO_INCREMENT PRIMARY KEY,
    Project_ID INT NOT NULL,
    Requirement_Desc VARCHAR(255) NOT NULL,
    CONSTRAINT fk_req_project FOREIGN KEY (Project_ID) REFERENCES PROJECT(Project_ID) ON DELETE CASCADE
);

CREATE TABLE PROJECT_SKILL (
    Project_ID INT NOT NULL,
    Skill_ID INT NOT NULL,
    PRIMARY KEY (Project_ID, Skill_ID),
    CONSTRAINT fk_ps_project FOREIGN KEY (Project_ID) REFERENCES PROJECT(Project_ID) ON DELETE CASCADE,
    CONSTRAINT fk_ps_skill FOREIGN KEY (Skill_ID) REFERENCES AI_SKILL(Skill_ID) ON DELETE CASCADE
);

CREATE TABLE PROPOSAL (
    Proposal_ID INT AUTO_INCREMENT PRIMARY KEY,
    Project_ID INT NOT NULL,
    Freelancer_ID INT NOT NULL,
    Proposed_Budget DECIMAL(10,2) NOT NULL CHECK (Proposed_Budget > 0),
    Estimated_Duration INT NOT NULL CHECK (Estimated_Duration > 0),
    Cover_Letter TEXT NOT NULL,
    Status ENUM('Pending', 'Accepted', 'Rejected') DEFAULT 'Pending',
    Submitted_Date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_prop_project FOREIGN KEY (Project_ID) REFERENCES PROJECT(Project_ID) ON DELETE CASCADE,
    CONSTRAINT fk_prop_freelancer FOREIGN KEY (Freelancer_ID) REFERENCES FREELANCER(Freelancer_ID) ON DELETE CASCADE,
    UNIQUE KEY uq_project_freelancer (Project_ID, Freelancer_ID)
);

CREATE TABLE ASSIGNMENT (
    Assignment_ID INT AUTO_INCREMENT PRIMARY KEY,
    Proposal_ID INT NOT NULL UNIQUE,
    Project_ID INT NOT NULL UNIQUE,
    Freelancer_ID INT NOT NULL,
    Agreed_Amount DECIMAL(10,2) NOT NULL CHECK (Agreed_Amount > 0),
    Assignment_Date DATE NOT NULL,
    Status ENUM('Active', 'Completed', 'Cancelled') DEFAULT 'Active',
    CONSTRAINT fk_assign_proposal FOREIGN KEY (Proposal_ID) REFERENCES PROPOSAL(Proposal_ID) ON DELETE CASCADE,
    CONSTRAINT fk_assign_project FOREIGN KEY (Project_ID) REFERENCES PROJECT(Project_ID) ON DELETE CASCADE,
    CONSTRAINT fk_assign_freelancer FOREIGN KEY (Freelancer_ID) REFERENCES FREELANCER(Freelancer_ID) ON DELETE CASCADE
);

CREATE TABLE PAYMENT (
    Payment_ID INT AUTO_INCREMENT PRIMARY KEY,
    Assignment_ID INT NOT NULL,
    Amount DECIMAL(10,2) NOT NULL CHECK (Amount > 0),
    Payment_Method ENUM('Bank Transfer', 'Card', 'Escrow', 'Wire') DEFAULT 'Escrow',
    Payment_Date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    Status ENUM('Pending', 'Completed', 'Refunded') DEFAULT 'Pending',
    CONSTRAINT fk_pay_assignment FOREIGN KEY (Assignment_ID) REFERENCES ASSIGNMENT(Assignment_ID) ON DELETE CASCADE
);

CREATE TABLE REVIEW (
    Review_ID INT AUTO_INCREMENT PRIMARY KEY,
    Assignment_ID INT NOT NULL,
    Reviewer_Role ENUM('Client', 'Freelancer') NOT NULL,
    Rating TINYINT NOT NULL CHECK (Rating BETWEEN 1 AND 5),
    Comment TEXT NOT NULL,
    Review_Date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_rev_assignment FOREIGN KEY (Assignment_ID) REFERENCES ASSIGNMENT(Assignment_ID) ON DELETE CASCADE,
    UNIQUE KEY uq_assignment_reviewer (Assignment_ID, Reviewer_Role)
);

-- Functions, Triggers, Views & Stored Procedures

DELIMITER //

CREATE FUNCTION fn_calculate_platform_fee(p_amount DECIMAL(10,2))
RETURNS DECIMAL(10,2)
DETERMINISTIC
BEGIN
    RETURN ROUND(p_amount * 0.10, 2);
END //

CREATE FUNCTION fn_get_freelancer_avg_rating(p_freelancer_id INT)
RETURNS DECIMAL(3,2)
READS SQL DATA
BEGIN
    DECLARE v_avg DECIMAL(3,2);
    SELECT COALESCE(ROUND(AVG(r.Rating), 2), 5.00)
    INTO v_avg
    FROM REVIEW r
    INNER JOIN ASSIGNMENT a ON r.Assignment_ID = a.Assignment_ID
    WHERE a.Freelancer_ID = p_freelancer_id AND r.Reviewer_Role = 'Client';
    RETURN v_avg;
END //

CREATE TRIGGER trg_after_assignment_insert
AFTER INSERT ON ASSIGNMENT
FOR EACH ROW
BEGIN
    UPDATE PROJECT
    SET Status = 'In Progress'
    WHERE Project_ID = NEW.Project_ID;

    UPDATE PROPOSAL
    SET Status = 'Accepted'
    WHERE Proposal_ID = NEW.Proposal_ID;

    UPDATE PROPOSAL
    SET Status = 'Rejected'
    WHERE Project_ID = NEW.Project_ID
      AND Proposal_ID <> NEW.Proposal_ID
      AND Status = 'Pending';

    INSERT INTO PAYMENT (Assignment_ID, Amount, Payment_Method, Status)
    VALUES (NEW.Assignment_ID, NEW.Agreed_Amount, 'Escrow', 'Pending');
END //

CREATE TRIGGER trg_after_payment_completed
AFTER UPDATE ON PAYMENT
FOR EACH ROW
BEGIN
    IF NEW.Status = 'Completed' AND OLD.Status <> 'Completed' THEN
        UPDATE ASSIGNMENT
        SET Status = 'Completed'
        WHERE Assignment_ID = NEW.Assignment_ID;

        UPDATE PROJECT p
        INNER JOIN ASSIGNMENT a ON p.Project_ID = a.Project_ID
        SET p.Status = 'Completed'
        WHERE a.Assignment_ID = NEW.Assignment_ID;
    END IF;
END //

CREATE OR REPLACE VIEW vw_project_overview AS
SELECT
    p.Project_ID,
    p.Client_ID,
    p.Title,
    p.Description,
    p.Budget,
    p.Deadline,
    p.Status,
    p.Posted_At,
    c.Organization_Name,
    c.Contact_Name,
    c.Address AS Client_Address,
    c.Phone AS Client_Phone,
    (SELECT COUNT(*) FROM PROPOSAL pr WHERE pr.Project_ID = p.Project_ID) AS Proposal_Count,
    GROUP_CONCAT(DISTINCT s.Skill_Name SEPARATOR '||') AS Required_Skills,
    GROUP_CONCAT(DISTINCT r.Requirement_Desc SEPARATOR '||') AS Requirements
FROM PROJECT p
INNER JOIN CLIENT c ON p.Client_ID = c.Client_ID
LEFT JOIN PROJECT_SKILL ps ON p.Project_ID = ps.Project_ID
LEFT JOIN AI_SKILL s ON ps.Skill_ID = s.Skill_ID
LEFT JOIN PROJECT_REQUIREMENT r ON p.Project_ID = r.Project_ID
GROUP BY p.Project_ID, p.Client_ID, p.Title, p.Description, p.Budget, p.Deadline, p.Status, p.Posted_At, c.Organization_Name, c.Contact_Name, c.Address, c.Phone;

CREATE OR REPLACE VIEW vw_freelancer_summary AS
SELECT
    f.Freelancer_ID,
    f.Name,
    f.Email,
    f.Hourly_Rate,
    fn_get_freelancer_avg_rating(f.Freelancer_ID) AS Avg_Rating,
    COUNT(DISTINCT a.Assignment_ID) AS Total_Assignments,
    COALESCE(SUM(a.Agreed_Amount), 0.00) AS Total_Contract_Value,
    COALESCE(SUM(CASE WHEN pay.Status = 'Completed' THEN pay.Amount ELSE 0.00 END), 0.00) AS Total_Earned
FROM FREELANCER f
LEFT JOIN ASSIGNMENT a ON f.Freelancer_ID = a.Freelancer_ID
LEFT JOIN PAYMENT pay ON a.Assignment_ID = pay.Assignment_ID
GROUP BY f.Freelancer_ID, f.Name, f.Email, f.Hourly_Rate;

CREATE OR REPLACE VIEW vw_client_summary AS
SELECT
    c.Client_ID,
    c.Organization_Name,
    c.Contact_Name,
    c.Email,
    COUNT(DISTINCT p.Project_ID) AS Total_Projects,
    SUM(CASE WHEN p.Status = 'Open' THEN 1 ELSE 0 END) AS Open_Projects,
    SUM(CASE WHEN p.Status = 'In Progress' THEN 1 ELSE 0 END) AS Active_Projects,
    SUM(CASE WHEN p.Status = 'Completed' THEN 1 ELSE 0 END) AS Completed_Projects,
    COALESCE(SUM(p.Budget), 0.00) AS Total_Budget_Posted
FROM CLIENT c
LEFT JOIN PROJECT p ON c.Client_ID = p.Client_ID
GROUP BY c.Client_ID, c.Organization_Name, c.Contact_Name, c.Email;

CREATE OR REPLACE VIEW vw_assignment_payment_summary AS
SELECT
    a.Assignment_ID,
    a.Project_ID,
    p.Title AS Project_Title,
    p.Status AS Project_Status,
    c.Client_ID,
    c.Organization_Name,
    f.Freelancer_ID,
    f.Name AS Freelancer_Name,
    a.Agreed_Amount,
    fn_calculate_platform_fee(a.Agreed_Amount) AS Platform_Fee,
    a.Assignment_Date,
    a.Status AS Assignment_Status,
    pay.Payment_ID,
    pay.Amount AS Payment_Amount,
    pay.Payment_Method,
    pay.Payment_Date,
    pay.Status AS Payment_Status
FROM ASSIGNMENT a
INNER JOIN PROJECT p ON a.Project_ID = p.Project_ID
INNER JOIN CLIENT c ON p.Client_ID = c.Client_ID
INNER JOIN FREELANCER f ON a.Freelancer_ID = f.Freelancer_ID
LEFT JOIN PAYMENT pay ON a.Assignment_ID = pay.Assignment_ID;

CREATE PROCEDURE sp_create_project(
    IN p_client_id INT,
    IN p_title VARCHAR(180),
    IN p_description TEXT,
    IN p_budget DECIMAL(10,2),
    IN p_deadline DATE
)
BEGIN
    INSERT INTO PROJECT (Client_ID, Title, Description, Budget, Deadline, Status)
    VALUES (p_client_id, p_title, p_description, p_budget, p_deadline, 'Open');
    SELECT LAST_INSERT_ID() AS Project_ID;
END //

CREATE PROCEDURE sp_assign_freelancer(IN p_proposal_id INT)
BEGIN
    DECLARE v_project_id INT;
    DECLARE v_freelancer_id INT;
    DECLARE v_proposed_budget DECIMAL(10,2);

    SELECT Project_ID, Freelancer_ID, Proposed_Budget
    INTO v_project_id, v_freelancer_id, v_proposed_budget
    FROM PROPOSAL
    WHERE Proposal_ID = p_proposal_id;

    INSERT INTO ASSIGNMENT (Proposal_ID, Project_ID, Freelancer_ID, Agreed_Amount, Assignment_Date, Status)
    VALUES (p_proposal_id, v_project_id, v_freelancer_id, v_proposed_budget, CURDATE(), 'Active');

    SELECT LAST_INSERT_ID() AS Assignment_ID;
END //

CREATE PROCEDURE sp_get_freelancers_by_skill(IN p_skill_name VARCHAR(100))
BEGIN
    SELECT
        f.Freelancer_ID,
        f.Name,
        f.Email,
        f.Bio,
        f.Hourly_Rate,
        fn_get_freelancer_avg_rating(f.Freelancer_ID) AS Avg_Rating,
        s.Skill_Name
    FROM FREELANCER f
    INNER JOIN FREELANCER_SKILL fs ON f.Freelancer_ID = fs.Freelancer_ID
    INNER JOIN AI_SKILL s ON fs.Skill_ID = s.Skill_ID
    WHERE s.Skill_Name LIKE CONCAT('%', p_skill_name, '%')
    ORDER BY Avg_Rating DESC, f.Hourly_Rate ASC;
END //

CREATE PROCEDURE sp_revenue_report()
BEGIN
    SELECT
        COUNT(DISTINCT a.Assignment_ID) AS Total_Assignments,
        COALESCE(SUM(a.Agreed_Amount), 0.00) AS Gross_Contract_Value,
        COALESCE(SUM(CASE WHEN pay.Status = 'Completed' THEN pay.Amount ELSE 0.00 END), 0.00) AS Collected_Revenue,
        COALESCE(SUM(fn_calculate_platform_fee(a.Agreed_Amount)), 0.00) AS Platform_Fee_Revenue,
        COALESCE(SUM(CASE WHEN pay.Status <> 'Completed' THEN pay.Amount ELSE 0.00 END), 0.00) AS Pending_Balance
    FROM ASSIGNMENT a
    LEFT JOIN PAYMENT pay ON a.Assignment_ID = pay.Assignment_ID;
END //

DELIMITER ;



INSERT INTO CLIENT (Organization_Name, Contact_Name, Email, Password, Address, Phone) VALUES
('FinSight Analytics Ltd', 'Marcus Vance', 'mvance@finsight.io', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '14 Bishopsgate, London', '+44 20 7946 0101'),
('MedCore Diagnostics', 'Dr. Priya Nair', 'pnair@medcore.org', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '8 Biopolis Way, Singapore', '+65 6789 2002'),
('RetailPulse Global', 'Hannah Lindqvist', 'hlindqvist@retailpulse.com', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Sveavagen 44, Stockholm', '+46 8 501 2400'),
('AeroVision Systems', 'Kenji Takahashi', 'ktakahashi@aerovision.jp', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '2-1 Marunouchi, Tokyo', '+81 3 5555 0199'),
('LexiLegal Tech', 'Sarah Jenkins', 'sjenkins@lexilegal.co.uk', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '22 Fleet Street, London', '+44 20 7946 0304'),
('GreenGrid Energy', 'Liam O''Connor', 'loconnor@greengrid.ie', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '19 Merrion Square, Dublin', '+353 1 660 8821'),
('EduSpark Labs', 'Amara Mensah', 'amensah@eduspark.edu', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '200 King St W, Toronto', '+1 416 555 0144'),
('LogiChain Systems', 'Carlos Mendez', 'cmendez@logichain.com', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '500 Congress Ave, Austin', '+1 512 555 0188'),
('NovaMedia Studios', 'Chloe Dubois', 'cdubois@novamedia.fr', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '12 Rue de Rivoli, Paris', '+33 1 42 68 55 00'),
('CyberShield Corp', 'David Kim', 'dkim@cybershield.kr', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '150 Teheran-ro, Seoul', '+82 2 555 0177');

INSERT INTO FREELANCER (Name, Email, Password, Bio, Hourly_Rate) VALUES
('Aisha Rahman', 'aisha.rahman@aivora.io', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Senior LLM & RAG Systems Engineer specializing in production retrieval pipelines.', 95.00),
('Lukas Weber', 'lukas.weber@aivora.io', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Computer Vision & PyTorch Specialist for real-time inspection and edge AI.', 85.00),
('Kavindu Perera', 'kavindu.perera@aivora.io', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Machine Learning & MLOps Architect deploying scalable models on cloud.', 70.00),
('Elena Rostova', 'elena.rostova@aivora.io', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'NLP & Conversational AI Engineer focused on transformer classification.', 80.00),
('Mateo Silva', 'mateo.silva@aivora.io', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Deep Learning & Time-Series forecasting specialist for retail and energy.', 75.00),
('Mei Lin Tan', 'meilin.tan@aivora.io', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Data Analytics & BI Visualization Lead building predictive SQL pipelines.', 65.00),
('Omar Farooq', 'omar.farooq@aivora.io', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Generative AI & Agentic Workflows developer using multi-agent orchestration.', 90.00),
('Sophia Martinez', 'sophia.m@aivora.io', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Healthcare AI & Bio-Imaging researcher working with DICOM segmentation.', 105.00),
('Nimal Jayasinghe', 'nimal.j@aivora.io', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Applied Data Scientist for churn modeling and fraud detection.', 55.00),
('Chloe Bennett', 'chloe.bennett@aivora.io', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Reinforcement Learning & Robotics AI engineer.', 110.00);

INSERT INTO AI_SKILL (Skill_Name, Description) VALUES
('PyTorch & Deep Learning', 'Neural network architecture design, training, and GPU optimization.'),
('LLM Fine-Tuning & RAG', 'Retrieval-Augmented Generation, embeddings, and vector search.'),
('YOLOv8 & Object Detection', 'Real-time bounding box detection and visual inspection pipelines.'),
('Transformer NLP & NER', 'Text classification, sentiment scoring, and entity extraction.'),
('Scikit-Learn & XGBoost', 'Tabular supervised learning, gradient boosting, and feature engineering.'),
('Time-Series Forecasting', 'Demand, telemetry, and financial time-series modeling.'),
('Predictive Data Analytics', 'Statistical modeling, SQL warehousing, and KPI reporting.'),
('AI Agent Orchestration', 'Multi-agent workflows and structured tool calling.'),
('Medical Image Segmentation', 'U-Net and vision transformer architectures for clinical scans.'),
('MLOps & Model Deployment', 'Docker, FastAPI, MLflow, and automated model serving.');

INSERT INTO FREELANCER_SKILL (Freelancer_ID, Skill_ID) VALUES
(1, 2), (1, 8), (1, 4),
(2, 3), (2, 1), (2, 9),
(3, 5), (3, 10), (3, 6),
(4, 4), (4, 2),
(5, 1), (5, 6),
(6, 7), (6, 5),
(7, 2), (7, 8),
(8, 9), (8, 1),
(9, 5), (9, 7),
(10, 1), (10, 10);

INSERT INTO AI_SERVICE (Service_Name, Description) VALUES
('Enterprise RAG Chatbot', 'Custom document Q&A system with citations and vector retrieval.'),
('Quality Inspection Vision Model', 'Automated visual defect detection model for production lines.'),
('End-to-End MLOps Pipeline', 'Automated model training, registry, and containerized API serving.'),
('Multilingual Sentiment Analyzer', 'Fine-tuned transformer API for customer feedback classification.'),
('Retail Demand Forecasting Engine', 'Multi-horizon SKU demand forecasting with automated backtesting.'),
('Executive KPI Analytics Portal', 'Automated SQL ETL and interactive forecasting dashboard.'),
('Autonomous Multi-Agent Assistant', 'Custom multi-agent research workflow with tool integration.'),
('Medical X-Ray Segmentation Prototype', 'Validated segmentation model with clinical preprocessing pipeline.'),
('Customer Churn Prediction Model', 'Gradient boosted churn scoring pipeline with feature explanations.'),
('Model Quantization & Optimization', 'ONNX/TensorRT optimization to reduce inference latency.');

INSERT INTO FREELANCER_SERVICE (Freelancer_ID, AI_Service_ID, Service_Fee) VALUES
(1, 1, 2800.00),
(2, 2, 3200.00),
(3, 3, 2400.00),
(4, 4, 1800.00),
(5, 5, 2200.00),
(6, 6, 1500.00),
(7, 7, 2600.00),
(8, 8, 4500.00),
(9, 9, 1600.00),
(10, 10, 2900.00);

INSERT INTO PROJECT (Client_ID, Title, Description, Budget, Deadline, Status) VALUES
(1, 'Real-Time Credit Card Fraud Detection Pipeline', 'Build an XGBoost + anomaly detection ML pipeline processing 5,000 transactions/sec.', 5500.00, '2026-12-20', 'Open'),
(2, 'Automated Chest X-Ray Triage & Segmentation AI', 'Develop a PyTorch segmentation model to flag pulmonary anomalies from scans.', 8200.00, '2027-01-15', 'Open'),
(3, 'Multi-Channel E-Commerce Demand Forecasting', 'Forecast weekly SKU demand across 120 retail locations using time-series ML.', 4000.00, '2026-12-28', 'Open'),
(4, 'Drone Visual Obstacle Avoidance Model', 'Optimize a lightweight YOLOv8 object detector for Jetson edge hardware.', 6800.00, '2027-01-10', 'Open'),
(5, 'Legal Contract Clause Extraction & RAG Assistant', 'Build a secure RAG system to extract indemnity clauses over 50k PDFs.', 6200.00, '2026-12-22', 'Open'),
(6, 'Smart Grid Solar Output Forecasting', 'Deep learning model predicting hourly solar generation using weather telemetry.', 4800.00, '2027-01-05', 'Open'),
(7, 'AI Essay Grading & Rubric Feedback Engine', 'NLP pipeline scoring student essays against structured rubrics.', 3500.00, '2026-12-30', 'Open'),
(8, 'Supply Chain Route Delay Analytics Dashboard', 'Build predictive delay models and an analytics portal over logistics data.', 3200.00, '2026-12-18', 'Open'),
(9, 'Automated Video Script & Storyboard Generator', 'Multi-agent Generative AI workflow producing structured video scripts.', 2900.00, '2026-12-25', 'Open'),
(10, 'Phishing Email Transformer Classifier', 'Train a lightweight transformer classifier to detect zero-day phishing.', 5100.00, '2027-01-12', 'Open');

INSERT INTO PROJECT_REQUIREMENT (Project_ID, Requirement_Desc) VALUES
(1, 'Process 5,000 transactions/sec with sub-50ms inference latency.'),
(1, 'Include feature-level SHAP explainability outputs.'),
(2, 'Achieve at least 94% sensitivity on validation scan cohorts.'),
(3, 'Support multi-horizon weekly forecasts across 120 store locations.'),
(4, 'Quantize weights for real-time edge board deployment.'),
(5, 'Provide exact document page and clause citations in answers.'),
(6, 'Ingest hourly meteorological telemetry feeds.'),
(7, 'Return per-criterion rubric scores and feedback notes.'),
(8, 'Highlight delayed shipments by carrier and corridor.'),
(9, 'Export structured scene-by-scene storyboard JSON.');

INSERT INTO PROJECT_SKILL (Project_ID, Skill_ID) VALUES
(1, 5), (1, 10),
(2, 9), (2, 1),
(3, 6),
(4, 3), (4, 10),
(5, 2), (5, 4),
(6, 1), (6, 6),
(7, 4),
(8, 7), (8, 6),
(9, 8), (9, 2),
(10, 4);

INSERT INTO PROPOSAL (Project_ID, Freelancer_ID, Proposed_Budget, Estimated_Duration, Cover_Letter, Status) VALUES
(1, 3, 5200.00, 18, 'Built 4 production fraud detection systems using XGBoost and MLflow.', 'Pending'),
(1, 9, 4800.00, 21, 'Experienced in imbalanced financial datasets with full explainability reports.', 'Pending'),
(2, 8, 8000.00, 25, 'Healthcare AI researcher with 7 years in medical image segmentation.', 'Pending'),
(2, 2, 7600.00, 22, 'Strong PyTorch computer vision background including medical benchmarks.', 'Pending'),
(3, 5, 3850.00, 15, 'Built multi-SKU forecasting pipelines reducing stockouts by 24%.', 'Pending'),
(4, 2, 6500.00, 20, 'YOLOv8 specialist with hands-on Jetson edge deployment experience.', 'Pending'),
(5, 1, 6000.00, 16, 'Architected enterprise legal RAG systems with strict source citation guardrails.', 'Pending'),
(5, 7, 5700.00, 18, 'Can deliver a multi-agent RAG pipeline with automated clause extraction.', 'Pending'),
(6, 5, 4600.00, 18, 'Deep learning time-series specialist experienced in energy telemetry.', 'Pending'),
(7, 4, 3400.00, 14, 'NLP specialist with extensive rubric-based text evaluation experience.', 'Pending'),
(8, 6, 3100.00, 12, 'Can deliver end-to-end SQL predictive analytics and interactive dashboards.', 'Pending'),
(9, 7, 2800.00, 10, 'Multi-agent GenAI developer ready to build your storyboard workflow.', 'Pending');


CALL sp_assign_freelancer(3);  -- Assignment 1 -> Project 2 (In Progress)
CALL sp_assign_freelancer(7);  -- Assignment 2 -> Project 5 (Will be Completed)
CALL sp_assign_freelancer(10); -- Assignment 3 -> Project 7 (Will be Completed)
CALL sp_assign_freelancer(11); -- Assignment 4 -> Project 8 (In Progress)


UPDATE PAYMENT SET Payment_Method = 'Bank Transfer', Status = 'Completed' WHERE Assignment_ID = 2;
UPDATE PAYMENT SET Payment_Method = 'Card', Status = 'Completed' WHERE Assignment_ID = 3;

INSERT INTO REVIEW (Assignment_ID, Reviewer_Role, Rating, Comment) VALUES
(2, 'Client', 5, 'Aisha delivered the legal RAG system ahead of schedule with accurate citations.'),
(2, 'Freelancer', 5, 'Clear requirements and prompt milestone sign-off from LexiLegal Tech.'),
(3, 'Client', 5, 'Elena built an accurate NLP grading engine aligned with our rubrics.'),
(3, 'Freelancer', 4, 'Smooth collaboration and clear evaluation dataset from EduSpark Labs.');
