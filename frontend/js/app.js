const state = {
  user: null,
  activeTab: 'find-work',
  statusFilter: 'All',
  searchQuery: '',
  searchType: 'jobs',
  projects: [],
  freelancers: [],
  services: [],
  proposals: [],
  payments: [],
  reviews: [],
  catalog: { skills: [], services: [] },
  adminData: { clients: [], freelancers: [], skills: [], services: [] },
  analytics: null,
  charts: []
};

const ROLE_TABS = {
  Freelancer: [
    { id: 'find-work', label: 'Find Work' },
    { id: 'find-talent', label: 'Talent & Services' },
    { id: 'proposals', label: 'Proposals & Contracts' }
  ],
  Client: [
    { id: 'find-work', label: 'Projects' },
    { id: 'find-talent', label: 'Find Talent' },
    { id: 'proposals', label: 'Proposals & Payments' }
  ],
  Admin: [
    { id: 'admin', label: 'Admin Console' },
    { id: 'find-work', label: 'All Projects' },
    { id: 'find-talent', label: 'Talent & Services' },
    { id: 'proposals', label: 'Contracts & Payments' }
  ],
  Manager: [
    { id: 'reports', label: 'Analytics & Reports' },
    { id: 'find-work', label: 'Projects Overview' },
    { id: 'proposals', label: 'Assignments Ledger' }
  ]
};

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtMoney(val) {
  return '$' + Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 4000);
}

function statusClass(status) {
  return 'status-' + String(status || '').replace(/\s+/g, '-');
}

function setAuthMode(mode) {
  const isLogin = mode === 'login';
  document.getElementById('tabLogin').classList.toggle('active', isLogin);
  document.getElementById('tabRegister').classList.toggle('active', !isLogin);
  document.getElementById('loginForm').classList.toggle('hidden', !isLogin);
  document.getElementById('registerForm').classList.toggle('hidden', isLogin);
  showAuthError('');
}

function toggleRoleFields() {
  const role = document.getElementById('regRole').value;
  document.getElementById('freelancerRegFields').classList.toggle('hidden', role !== 'Freelancer');
  document.getElementById('clientRegFields').classList.toggle('hidden', role !== 'Client');
}

function fillDemo(email, password) {
  setAuthMode('login');
  document.getElementById('loginEmail').value = email;
  document.getElementById('loginPassword').value = password;
}

function showAuthError(msg) {
  const el = document.getElementById('authError');
  if (!msg) {
    el.style.display = 'none';
    el.textContent = '';
  } else {
    el.style.display = 'block';
    el.textContent = msg;
  }
}

async function handleLogin(e) {
  e.preventDefault();
  showAuthError('');
  try {
    const res = await API.login({
      email: document.getElementById('loginEmail').value,
      password: document.getElementById('loginPassword').value
    });
    setAuthToken(res.token);
    state.user = res.user;
    await enterApp();
  } catch (err) {
    showAuthError(err.message);
  }
}

async function handleRegister(e) {
  e.preventDefault();
  showAuthError('');
  try {
    const role = document.getElementById('regRole').value;
    const payload = {
      role,
      email: document.getElementById('regEmail').value,
      password: document.getElementById('regPassword').value,
      name: document.getElementById('regName').value,
      hourly_rate: document.getElementById('regRate').value,
      bio: document.getElementById('regBio').value,
      org_name: document.getElementById('regOrg').value,
      cont_name: document.getElementById('regCont').value,
      address: document.getElementById('regAddr').value,
      phone: document.getElementById('regPhone').value
    };
    const res = await API.register(payload);
    setAuthToken(res.token);
    state.user = res.user;
    await enterApp();
    showToast(`Welcome to Aivora, ${res.user.name}!`);
  } catch (err) {
    showAuthError(err.message);
  }
}

function handleLogout() {
  setAuthToken(null);
  state.user = null;
  document.getElementById('appShell').classList.add('hidden');
  document.getElementById('authScreen').classList.remove('hidden');
  document.getElementById('loginPassword').value = '';
}

async function initApp() {
  const token = getAuthToken();
  if (!token) return;
  try {
    const res = await API.me();
    state.user = res.user;
    await enterApp();
  } catch {
    setAuthToken(null);
  }
}

function buildNavForRole() {
  const tabs = ROLE_TABS[state.user.role] || ROLE_TABS.Freelancer;
  const nav = document.getElementById('navLinks');
  nav.innerHTML = tabs.map(t => `
    <button class="nav-btn ${state.activeTab === t.id ? 'active' : ''}" data-tab="${t.id}" onclick="switchTab('${t.id}')">${escapeHtml(t.label)}</button>
  `).join('');
}

function goHomeForRole() {
  const tabs = ROLE_TABS[state.user.role] || ROLE_TABS.Freelancer;
  switchTab(tabs[0].id);
}

async function enterApp() {
  document.getElementById('authScreen').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
  document.getElementById('userDisplayName').textContent = state.user.name;
  document.getElementById('userRoleBadge').textContent = state.user.role;

  const tabs = ROLE_TABS[state.user.role] || ROLE_TABS.Freelancer;
  state.activeTab = tabs[0].id;
  buildNavForRole();

  const banner = document.getElementById('dbBanner');
  try {
    await API.checkHealth();
    banner.className = 'db-banner';
    banner.innerHTML = `<span>Aivora Marketplace &bull; Connected</span><span>Signed in as <strong>${escapeHtml(state.user.email)}</strong> (${escapeHtml(state.user.role)})</span>`;
    await loadCoreData();
    renderView();
  } catch (err) {
    banner.className = 'db-banner error';
    banner.textContent = 'Server offline. Start the backend server and check your MySQL connection.';
  }
}

async function loadCoreData() {
  const tasks = [
    API.getProjects(),
    API.getFreelancers(),
    API.getServices(),
    API.getProposals(),
    API.getPayments(),
    API.getReviews(),
    API.getCatalog()
  ];
  if (state.user.role === 'Admin') {
    tasks.push(API.getAdminOverview());
  }
  const results = await Promise.all(tasks);
  state.projects = results[0];
  state.freelancers = results[1];
  state.services = results[2];
  state.proposals = results[3];
  state.payments = results[4];
  state.reviews = results[5];
  state.catalog = results[6];
  if (state.user.role === 'Admin' && results[7]) {
    state.adminData = results[7];
  }
}

function switchTab(tab) {
  const allowed = (ROLE_TABS[state.user.role] || []).map(t => t.id);
  if (!allowed.includes(tab)) {
    showToast(`Your role (${state.user.role}) cannot access this section.`);
    return;
  }
  state.activeTab = tab;
  buildNavForRole();
  renderView();
}

function handleGlobalSearch() {
  state.searchQuery = document.getElementById('globalSearchInput').value.trim();
  state.searchType = document.getElementById('globalSearchType').value;
  const allowed = (ROLE_TABS[state.user.role] || []).map(t => t.id);
  if (state.searchType === 'talent' && allowed.includes('find-talent')) {
    switchTab('find-talent');
  } else if (allowed.includes('find-work')) {
    switchTab('find-work');
  }
}

async function renderView() {
  const root = document.getElementById('appRoot');
  state.charts.forEach(c => c.destroy());
  state.charts = [];

  if (state.activeTab === 'find-work') renderFindWork(root);
  else if (state.activeTab === 'find-talent') renderFindTalent(root);
  else if (state.activeTab === 'proposals') renderProposalsAndContracts(root);
  else if (state.activeTab === 'reports') await renderReports(root);
  else if (state.activeTab === 'admin') renderAdmin(root);
}

function renderFindWork(root) {
  const role = state.user.role;
  const statuses = ['All', 'Open', 'In Progress', 'Completed', 'Cancelled'];

  const filtered = state.projects.filter(p => {
    const matchStatus = state.statusFilter === 'All' || p.Status === state.statusFilter;
    const q = state.searchQuery.toLowerCase();
    const matchSearch = !q ||
      String(p.Title).toLowerCase().includes(q) ||
      String(p.Description).toLowerCase().includes(q) ||
      String(p.Organization_Name).toLowerCase().includes(q) ||
      (p.Required_Skills || []).some(s => s.toLowerCase().includes(q));
    return matchStatus && matchSearch;
  });

  const openCount = state.projects.filter(p => p.Status === 'Open').length;

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>${role === 'Client' ? 'AI Projects Marketplace' : 'Available AI Projects'}</h1>
        <p>${role === 'Freelancer' ? 'Browse open AI projects and submit proposals.' : 'Track project requirements, required skills, and proposals.'}</p>
      </div>
      ${role === 'Client' ? `<button class="btn-primary" onclick="openPostProjectModal()">+ Post AI Project</button>` : ''}
    </div>

    <div class="filter-pills">
      ${statuses.map(st => `
        <button class="pill ${state.statusFilter === st ? 'active' : ''}" onclick="setStatusFilter('${st}')">${st}</button>
      `).join('')}
    </div>

    <div class="feed-layout">
      <div class="feed-list">
        ${filtered.length === 0 ? `<div style="padding:36px;text-align:center;color:var(--text-muted);">No matching projects found.</div>` :
          filtered.map(p => `
            <div class="job-card" onclick="openJobDrawer(${p.Project_ID})">
              <div class="job-meta-top">
                <span>Deadline: ${escapeHtml(String(p.Deadline).slice(0, 10))}</span>
                <span class="status-badge ${statusClass(p.Status)}">${escapeHtml(p.Status)}</span>
              </div>
              <div class="job-title">${escapeHtml(p.Title)}</div>
              <div class="job-specs">Fixed Budget: <strong>${fmtMoney(p.Budget)}</strong> &bull; Client: <strong>${escapeHtml(p.Organization_Name)}</strong> (${escapeHtml(p.Contact_Name)})</div>
              <div class="job-desc">${escapeHtml(p.Description)}</div>
              <div class="skill-tags">
                ${(p.Required_Skills || []).map(sk => `<span class="skill-tag">${escapeHtml(sk)}</span>`).join('')}
              </div>
              <div class="job-footer">
                <span>${escapeHtml(p.Client_Address)}</span>
                <span>${escapeHtml(p.Client_Phone)}</span>
                <span>Proposals: <strong>${Number(p.Proposal_Count || 0)}</strong></span>
              </div>
            </div>
          `).join('')}
      </div>

      <aside>
        <div class="sidebar-card">
          <h3>Platform Summary</h3>
          <div class="stat-row"><span>Open Projects</span><strong>${openCount}</strong></div>
          <div class="stat-row"><span>Registered Freelancers</span><strong>${state.freelancers.length}</strong></div>
          <div class="stat-row"><span>Active Proposals</span><strong>${state.proposals.length}</strong></div>
          <div class="stat-row"><span>Freelancer Services</span><strong>${state.services.length}</strong></div>
        </div>
        <div class="sidebar-card">
          <h3>Your Role: ${escapeHtml(role)}</h3>
          <p style="font-size:13px;color:var(--text-muted);">
            ${
              role === 'Freelancer' ? 'Add AI skills and service fees to your profile, submit proposals, and review completed assignments.' :
              role === 'Client' ? 'Post projects with required skills and requirements, hire freelancers, complete payments, and submit reviews.' :
              role === 'Admin' ? 'Manage client and freelancer accounts, AI skills catalog, and AI service catalog.' :
              'Monitor revenue metrics, client/freelancer summaries, and export CSV reports.'
            }
          </p>
        </div>
      </aside>
    </div>
  `;
}

function setStatusFilter(st) {
  state.statusFilter = st;
  renderView();
}

function openJobDrawer(projectId) {
  const p = state.projects.find(item => item.Project_ID === projectId);
  if (!p) return;

  const role = state.user.role;
  const isOwner = role === 'Client' && p.Client_ID === state.user.id;
  const projectProposals = state.proposals.filter(pr => pr.Project_ID === projectId);
  const drawer = document.getElementById('jobDrawer');
  const content = document.getElementById('drawerContent');

  content.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
      <span class="status-badge ${statusClass(p.Status)}">${escapeHtml(p.Status)}</span>
      <button class="btn-outline btn-sm" onclick="closeJobDrawer()">Close &times;</button>
    </div>
    <h2 style="font-size:22px;margin-bottom:8px;">${escapeHtml(p.Title)}</h2>
    <p style="font-size:13px;color:var(--text-muted);margin-bottom:16px;">
      Posted by <strong>${escapeHtml(p.Organization_Name)}</strong> (${escapeHtml(p.Contact_Name)})
    </p>
    <div class="fee-box">
      <div class="stat-row"><span>Fixed Budget</span><strong>${fmtMoney(p.Budget)}</strong></div>
      <div class="stat-row"><span>Target Deadline</span><strong>${escapeHtml(String(p.Deadline).slice(0, 10))}</strong></div>
    </div>

    ${isOwner ? `
      <div class="form-group">
        <label>Update Project Status</label>
        <div style="display:flex;gap:8px;">
          <select id="ownerStatusSelect">
            ${['Open', 'In Progress', 'Completed', 'Cancelled'].map(s => `<option value="${s}" ${p.Status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
          <button class="btn-outline btn-sm" onclick="changeProjectStatus(${p.Project_ID})">Save</button>
        </div>
      </div>
    ` : ''}

    <h4 style="margin-bottom:6px;">Description</h4>
    <p style="font-size:14px;margin-bottom:16px;">${escapeHtml(p.Description)}</p>

    <h4 style="margin-bottom:8px;">Project Requirements</h4>
    <ul style="margin-left:18px;margin-bottom:16px;font-size:13px;">
      ${(p.Requirements || []).length > 0
        ? p.Requirements.map(r => `<li style="margin-bottom:4px;">${escapeHtml(r)}</li>`).join('')
        : '<li style="color:var(--text-muted);">No additional requirement notes listed.</li>'}
    </ul>

    <h4 style="margin-bottom:8px;">Required AI Skills</h4>
    <div class="skill-tags" style="margin-bottom:20px;">
      ${(p.Required_Skills || []).map(sk => `<span class="skill-tag">${escapeHtml(sk)}</span>`).join('') || '<span style="font-size:13px;color:var(--text-muted);">No specific skills tagged</span>'}
    </div>

    ${p.Status === 'Open' && role === 'Freelancer' ? `
      <button class="btn-primary" style="width:100%;margin-bottom:24px;" onclick="openProposalModal(${p.Project_ID})">
        Submit a Proposal
      </button>
    ` : ''}

    <h4 style="margin-bottom:10px;">Proposals (${projectProposals.length})</h4>
    ${projectProposals.length === 0 ? `<p style="font-size:13px;color:var(--text-muted);">No proposals visible for this project.</p>` :
      projectProposals.map(pr => `
        <div class="card" style="margin-bottom:12px;padding:16px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong>${escapeHtml(pr.Freelancer_Name)}</strong>
            <span class="status-badge ${statusClass(pr.Status)}">${escapeHtml(pr.Status)}</span>
          </div>
          <div style="font-size:13px;color:var(--text-muted);margin-bottom:8px;">
            Proposed Budget: <strong>${fmtMoney(pr.Proposed_Budget)}</strong> &bull; Est. Duration: ${Number(pr.Estimated_Duration)} days &bull; Rating: &#9733; ${Number(pr.Freelancer_Rating).toFixed(2)}
          </div>
          <p style="font-size:13px;margin-bottom:10px;">${escapeHtml(pr.Cover_Letter)}</p>
          ${isOwner && p.Status === 'Open' && pr.Status === 'Pending' ? `
            <button class="btn-primary btn-sm" onclick="hireProposal(${pr.Proposal_ID})">Hire Freelancer</button>
          ` : ''}
        </div>
      `).join('')}
  `;
  drawer.classList.add('open');
}

function closeJobDrawer() {
  document.getElementById('jobDrawer').classList.remove('open');
}

async function changeProjectStatus(projectId) {
  try {
    const newStatus = document.getElementById('ownerStatusSelect').value;
    const res = await API.updateProjectStatus(projectId, newStatus);
    closeJobDrawer();
    await loadCoreData();
    renderView();
    showToast(res.message);
  } catch (err) {
    showToast(err.message);
  }
}

function renderFindTalent(root) {
  const role = state.user.role;
  const q = state.searchQuery.toLowerCase();
  const filtered = state.freelancers.filter(f =>
    !q ||
    String(f.Name).toLowerCase().includes(q) ||
    String(f.Bio).toLowerCase().includes(q) ||
    (f.Skills || []).some(s => s.toLowerCase().includes(q))
  );

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>AI Talent &amp; Freelancer Services</h1>
        <p>Browse AI specialists, skills, and fixed-fee AI service offerings.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <input id="skillSearchInput" type="text" placeholder="Filter by skill (e.g. PyTorch, RAG)..." style="padding:8px 14px;border:1px solid var(--border-color);border-radius:999px;font-size:13px;">
        <button class="btn-outline btn-sm" onclick="filterBySkill()">Search Skill</button>
        ${role === 'Freelancer' ? `
          <button class="btn-outline btn-sm" onclick="openAddFreelancerSkillModal()">+ Add Skill</button>
          <button class="btn-primary btn-sm" onclick="openAddFreelancerServiceModal()">+ Offer Service</button>
        ` : ''}
      </div>
    </div>

    <div id="skillMatchBox" style="margin-bottom:20px;"></div>

    <div class="grid-2" style="margin-bottom:36px;">
      ${filtered.map(f => `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;">
            <div>
              <h3 style="font-size:17px;">${escapeHtml(f.Name)}</h3>
              <div style="font-size:13px;color:var(--text-muted);">${escapeHtml(f.Email)}</div>
            </div>
            <span class="badge-top">&#9733; ${Number(f.Avg_Rating).toFixed(2)}</span>
          </div>
          <p style="font-size:13px;color:var(--text-muted);margin-bottom:12px;">${escapeHtml(f.Bio)}</p>
          <div class="skill-tags">
            ${(f.Skills || []).map(sk => `<span class="skill-tag">${escapeHtml(sk)}</span>`).join('') || '<span style="font-size:12px;color:var(--text-muted);">No skills added yet</span>'}
          </div>
          <div class="job-footer" style="justify-content:space-between;border-top:1px solid var(--border-color);padding-top:12px;">
            <strong>${fmtMoney(f.Hourly_Rate)}/hr</strong>
            <span>Freelancer #${f.Freelancer_ID}</span>
          </div>
        </div>
      `).join('')}
    </div>

    <div class="page-header">
      <div>
        <h2 style="font-size:22px;">Freelancer AI Service Offerings</h2>
        <p>Services offered via the FREELANCER_SERVICE junction with custom service fees.</p>
      </div>
    </div>
    <div class="grid-2">
      ${state.services.map(s => `
        <div class="card">
          <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
            <span class="skill-tag">Service #${s.AI_Service_ID}</span>
            <strong>${fmtMoney(s.Service_Fee)}</strong>
          </div>
          <h3 style="font-size:16px;margin-bottom:6px;">${escapeHtml(s.Service_Name)}</h3>
          <p style="font-size:13px;color:var(--text-muted);margin-bottom:10px;">${escapeHtml(s.Description)}</p>
          <div style="font-size:12px;color:var(--text-muted);">
            Offered by <strong>${escapeHtml(s.Freelancer_Name)}</strong> (&starf; ${Number(s.Freelancer_Rating).toFixed(2)})
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

async function filterBySkill() {
  const skill = document.getElementById('skillSearchInput').value.trim();
  const box = document.getElementById('skillMatchBox');
  if (!skill) {
    box.innerHTML = '';
    return;
  }
  try {
    const matches = await API.getFreelancers({ skill });
    box.innerHTML = `
      <div class="sidebar-card">
        <h3>Skill Match Results for "${escapeHtml(skill)}" (${matches.length} found)</h3>
        ${matches.length === 0 ? '<p style="font-size:13px;">No freelancers matched that skill.</p>' : `
          <div class="table-wrapper" style="margin-bottom:0;background:#fff;">
            <table>
              <thead><tr><th>Freelancer</th><th>Matched Skill</th><th>Hourly Rate</th><th>Avg Rating</th></tr></thead>
              <tbody>
                ${matches.map(m => `
                  <tr>
                    <td><strong>${escapeHtml(m.Name)}</strong><br><small>${escapeHtml(m.Email)}</small></td>
                    <td>${escapeHtml(m.Skill_Name)}</td>
                    <td>${fmtMoney(m.Hourly_Rate)}/hr</td>
                    <td>&#9733; ${Number(m.Avg_Rating).toFixed(2)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  } catch (err) {
    showToast(err.message);
  }
}

function renderProposalsAndContracts(root) {
  const role = state.user.role;

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Assignments, Payments &amp; Proposals</h1>
        <p>Track active and completed contracts, release payments, and submit reviews.</p>
      </div>
    </div>

    <h2 style="font-size:19px;margin-bottom:12px;">Assignments &amp; Payment Ledger</h2>
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>Assignment</th>
            <th>Project &amp; Client</th>
            <th>Freelancer</th>
            <th>Agreed Amount</th>
            <th>Platform Fee (10%)</th>
            <th>Payment Method &amp; Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${state.payments.length === 0 ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);">No assignments found.</td></tr>` :
            state.payments.map(pay => {
              const isClientOwner = role === 'Client' && pay.Client_ID === state.user.id;
              const isFreelancerOwner = role === 'Freelancer' && pay.Freelancer_ID === state.user.id;
              const canReview = pay.Assignment_Status === 'Completed' && (isClientOwner || isFreelancerOwner);
              return `
                <tr>
                  <td>#${pay.Assignment_ID}<br><small>${escapeHtml(String(pay.Assignment_Date).slice(0, 10))}</small></td>
                  <td><strong>${escapeHtml(pay.Project_Title)}</strong><br><small>${escapeHtml(pay.Organization_Name)}</small></td>
                  <td>${escapeHtml(pay.Freelancer_Name)}</td>
                  <td><strong>${fmtMoney(pay.Agreed_Amount)}</strong></td>
                  <td>${fmtMoney(pay.Platform_Fee)}</td>
                  <td>${escapeHtml(pay.Payment_Method || 'Escrow')} &bull; <span class="status-badge ${statusClass(pay.Payment_Status)}">${escapeHtml(pay.Payment_Status || 'Pending')}</span></td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${isClientOwner && pay.Payment_Status !== 'Completed' && pay.Payment_ID ? `
                      <button class="btn-primary btn-sm" onclick="openPaymentModal(${pay.Payment_ID}, ${pay.Agreed_Amount}, '${escapeHtml(pay.Project_Title).replace(/'/g, "\'")}')">Pay</button>
                    ` : ''}
                    ${canReview ? `
                      <button class="btn-outline btn-sm" onclick="openReviewModal(${pay.Assignment_ID}, '${escapeHtml(pay.Project_Title).replace(/'/g, "\'")}')">Review</button>
                    ` : '<span style="color:var(--text-muted);font-size:12px;">—</span>'}
                  </td>
                </tr>
              `;
            }).join('')}
        </tbody>
      </table>
    </div>

    <h2 style="font-size:19px;margin-bottom:12px;">Proposals</h2>
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>Project</th>
            <th>Freelancer</th>
            <th>Proposed Budget</th>
            <th>Est. Duration</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${state.proposals.length === 0 ? `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">No proposals found.</td></tr>` :
            state.proposals.map(pr => `
              <tr>
                <td><strong>${escapeHtml(pr.Project_Title)}</strong><br><small>${escapeHtml(pr.Organization_Name)}</small></td>
                <td>${escapeHtml(pr.Freelancer_Name)} (&#9733; ${Number(pr.Freelancer_Rating).toFixed(2)})</td>
                <td>${fmtMoney(pr.Proposed_Budget)}</td>
                <td>${Number(pr.Estimated_Duration)} days</td>
                <td><span class="status-badge ${statusClass(pr.Status)}">${escapeHtml(pr.Status)}</span></td>
                <td>
                  ${role === 'Client' && pr.Client_ID === state.user.id && pr.Status === 'Pending' && pr.Project_Status === 'Open' ? `
                    <button class="btn-primary btn-sm" onclick="hireProposal(${pr.Proposal_ID})">Hire</button>
                  ` : '<span style="color:var(--text-muted);font-size:12px;">—</span>'}
                </td>
              </tr>
            `).join('')}
        </tbody>
      </table>
    </div>

    <h2 style="font-size:19px;margin-bottom:12px;">Verified Assignment Reviews</h2>
    <div class="grid-2">
      ${state.reviews.map(r => `
        <div class="card">
          <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
            <strong>${escapeHtml(r.Project_Title)}</strong>
            <span style="color:#d97706;font-weight:700;">${'&#9733;'.repeat(Number(r.Rating))} (${Number(r.Rating)}/5)</span>
          </div>
          <p style="font-size:13px;margin-bottom:8px;">"${escapeHtml(r.Comment)}"</p>
          <div style="font-size:12px;color:var(--text-muted);">
            Reviewer: <strong>${escapeHtml(r.Reviewer_Role)}</strong> &bull; Contract: ${escapeHtml(r.Organization_Name)} &amp; ${escapeHtml(r.Freelancer_Name)}
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

async function renderReports(root) {
  root.innerHTML = `<p style="padding:24px;">Loading analytics...</p>`;
  try {
    const data = await API.getAnalytics();
    state.analytics = data;
    const m = data.revenueMetrics;

    root.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Management Reports &amp; Analytics</h1>
          <p>Revenue summary, client budgets, and freelancer earnings across Aivora.</p>
        </div>
        <button class="btn-outline" onclick="exportReportCSV()">Export Summary CSV</button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Gross Contract Value</div><div class="kpi-value">${fmtMoney(m.Gross_Contract_Value)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Collected Revenue</div><div class="kpi-value" style="color:var(--primary);">${fmtMoney(m.Collected_Revenue)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Platform Fee (10%)</div><div class="kpi-value">${fmtMoney(m.Platform_Fee_Revenue)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Pending Escrow Balance</div><div class="kpi-value" style="color:var(--danger);">${fmtMoney(m.Pending_Balance)}</div></div>
      </div>

      <div class="charts-grid">
        <div class="card">
          <h3 style="margin-bottom:14px;">Top Freelancer Contract Value vs Earned</h3>
          <canvas id="freelancerChart" height="220"></canvas>
        </div>
        <div class="card">
          <h3 style="margin-bottom:14px;">Client Posted Budgets</h3>
          <canvas id="clientChart" height="220"></canvas>
        </div>
      </div>

      <h2 style="font-size:18px;margin-bottom:10px;">Freelancer Performance Summary (vw_freelancer_summary)</h2>
      <div class="table-wrapper">
        <table>
          <thead><tr><th>Freelancer</th><th>Hourly Rate</th><th>Avg Rating</th><th>Assignments</th><th>Contract Value</th><th>Total Earned</th></tr></thead>
          <tbody>
            ${data.freelancerSummary.map(f => `
              <tr>
                <td><strong>${escapeHtml(f.Name)}</strong><br><small>${escapeHtml(f.Email)}</small></td>
                <td>${fmtMoney(f.Hourly_Rate)}/hr</td>
                <td>&#9733; ${Number(f.Avg_Rating).toFixed(2)}</td>
                <td>${Number(f.Total_Assignments)}</td>
                <td>${fmtMoney(f.Total_Contract_Value)}</td>
                <td><strong>${fmtMoney(f.Total_Earned)}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <h2 style="font-size:18px;margin-bottom:10px;">Client Project Summary (vw_client_summary)</h2>
      <div class="table-wrapper">
        <table>
          <thead><tr><th>Organization</th><th>Contact</th><th>Total Projects</th><th>Open</th><th>In Progress</th><th>Completed</th><th>Total Budget</th></tr></thead>
          <tbody>
            ${data.clientSummary.map(c => `
              <tr>
                <td><strong>${escapeHtml(c.Organization_Name)}</strong></td>
                <td>${escapeHtml(c.Contact_Name)}</td>
                <td>${Number(c.Total_Projects)}</td>
                <td>${Number(c.Open_Projects)}</td>
                <td>${Number(c.Active_Projects)}</td>
                <td>${Number(c.Completed_Projects)}</td>
                <td><strong>${fmtMoney(c.Total_Budget_Posted)}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const topF = data.freelancerSummary.slice(0, 6);
    const ctx1 = document.getElementById('freelancerChart').getContext('2d');
    state.charts.push(new Chart(ctx1, {
      type: 'bar',
      data: {
        labels: topF.map(f => f.Name),
        datasets: [
          { label: 'Contract Value ($)', data: topF.map(f => f.Total_Contract_Value), backgroundColor: '#14a800', borderRadius: 6 },
          { label: 'Earned ($)', data: topF.map(f => f.Total_Earned), backgroundColor: '#001e00', borderRadius: 6 }
        ]
      },
      options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
    }));

    const topC = data.clientSummary.slice(0, 6);
    const ctx2 = document.getElementById('clientChart').getContext('2d');
    state.charts.push(new Chart(ctx2, {
      type: 'doughnut',
      data: {
        labels: topC.map(c => c.Organization_Name),
        datasets: [{
          data: topC.map(c => c.Total_Budget_Posted),
          backgroundColor: ['#14a800', '#001e00', '#5e6d55', '#3b82f6', '#f59e0b', '#10b981']
        }]
      },
      options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
    }));
  } catch (err) {
    root.innerHTML = `<p style="color:var(--danger);">${escapeHtml(err.message)}</p>`;
  }
}

function exportReportCSV() {
  if (!state.analytics) return;
  const rows = state.analytics.freelancerSummary;
  const header = ['Freelancer_ID', 'Name', 'Email', 'Hourly_Rate', 'Avg_Rating', 'Total_Assignments', 'Total_Contract_Value', 'Total_Earned'];
  const csv = [
    header.join(','),
    ...rows.map(r => [r.Freelancer_ID, `"${String(r.Name).replace(/"/g, '""')}"`, r.Email, r.Hourly_Rate, r.Avg_Rating, r.Total_Assignments, r.Total_Contract_Value, r.Total_Earned].join(','))
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'aivora_freelancer_analytics.csv';
  a.click();
}

function renderAdmin(root) {
  const { clients, freelancers, skills, services } = state.adminData;
  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Admin Console</h1>
        <p>Manage clients, freelancers, AI skills, and AI service catalog.</p>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:28px;">
      <div class="card">
        <h3 style="margin-bottom:12px;">Add AI Skill</h3>
        <form onsubmit="handleAdminAddSkill(event)">
          <div class="form-group">
            <label>Skill Name</label>
            <input id="adminSkillName" required placeholder="e.g. Reinforcement Learning">
          </div>
          <div class="form-group">
            <label>Description</label>
            <input id="adminSkillDesc" required placeholder="Brief technical description">
          </div>
          <button class="btn-primary" type="submit">Add Skill</button>
        </form>
        <div class="skill-tags" style="margin-top:14px;">
          ${skills.map(s => `<span class="skill-tag">${escapeHtml(s.Skill_Name)}</span>`).join('')}
        </div>
      </div>

      <div class="card">
        <h3 style="margin-bottom:12px;">Add AI Service to Catalog</h3>
        <form onsubmit="handleAdminAddService(event)">
          <div class="form-group">
            <label>Service Name</label>
            <input id="adminServiceName" required placeholder="e.g. Custom Fine-Tuned LLM API">
          </div>
          <div class="form-group">
            <label>Description</label>
            <input id="adminServiceDesc" required placeholder="Deliverable scope description">
          </div>
          <button class="btn-primary" type="submit">Add Service</button>
        </form>
        <div class="skill-tags" style="margin-top:14px;">
          ${services.map(s => `<span class="skill-tag">${escapeHtml(s.Service_Name)}</span>`).join('')}
        </div>
      </div>
    </div>

    <h2 style="font-size:19px;margin-bottom:12px;">Registered Clients (${clients.length})</h2>
    <div class="table-wrapper">
      <table>
        <thead><tr><th>ID</th><th>Organization</th><th>Contact</th><th>Email</th><th>Phone</th><th>Action</th></tr></thead>
        <tbody>
          ${clients.map(c => `
            <tr>
              <td>#${c.Client_ID}</td>
              <td><strong>${escapeHtml(c.Organization_Name)}</strong><br><small>${escapeHtml(c.Address)}</small></td>
              <td>${escapeHtml(c.Contact_Name)}</td>
              <td>${escapeHtml(c.Email)}</td>
              <td>${escapeHtml(c.Phone)}</td>
              <td><button class="btn-outline btn-sm" onclick="removeClient(${c.Client_ID})">Remove</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    <h2 style="font-size:19px;margin-bottom:12px;">Registered Freelancers (${freelancers.length})</h2>
    <div class="table-wrapper">
      <table>
        <thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Hourly Rate</th><th>Action</th></tr></thead>
        <tbody>
          ${freelancers.map(f => `
            <tr>
              <td>#${f.Freelancer_ID}</td>
              <td><strong>${escapeHtml(f.Name)}</strong></td>
              <td>${escapeHtml(f.Email)}</td>
              <td>${fmtMoney(f.Hourly_Rate)}/hr</td>
              <td><button class="btn-outline btn-sm" onclick="removeFreelancer(${f.Freelancer_ID})">Remove</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function openModal(html) {
  document.getElementById('modalBody').innerHTML = html;
  document.getElementById('modalOverlay').classList.add('open');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
}

function openPostProjectModal() {
  openModal(`
    <h2 style="margin-bottom:14px;">Post a New AI Project</h2>
    <form onsubmit="handleCreateProject(event)">
      <div class="form-group">
        <label>Project Title</label>
        <input id="projTitle" required placeholder="e.g. Enterprise RAG Document Assistant">
      </div>
      <div class="form-group">
        <label>Description</label>
        <textarea id="projDesc" rows="3" required placeholder="Describe project goals and deliverables..."></textarea>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div class="form-group">
          <label>Budget (USD)</label>
          <input id="projBudget" type="number" min="50" required value="3500">
        </div>
        <div class="form-group">
          <label>Deadline</label>
          <input id="projDeadline" type="date" required value="2027-01-20">
        </div>
      </div>
      <div class="form-group">
        <label>Required AI Skills (Select one or more)</label>
        <div class="checkbox-grid">
          ${state.catalog.skills.map(s => `
            <label class="checkbox-item">
              <input type="checkbox" name="projSkills" value="${s.Skill_ID}">
              <span>${escapeHtml(s.Skill_Name)}</span>
            </label>
          `).join('')}
        </div>
      </div>
      <div class="form-group">
        <label>Key Project Requirement Note</label>
        <input id="projReqNote" placeholder="e.g. Must include citation accuracy benchmarks">
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn-outline" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn-primary">Publish Project</button>
      </div>
    </form>
  `);
}

async function handleCreateProject(e) {
  e.preventDefault();
  try {
    const selectedSkills = Array.from(document.querySelectorAll('input[name="projSkills"]:checked')).map(el => Number(el.value));
    const reqNote = document.getElementById('projReqNote').value.trim();
    await API.createProject({
      Title: document.getElementById('projTitle').value,
      Description: document.getElementById('projDesc').value,
      Budget: Number(document.getElementById('projBudget').value),
      Deadline: document.getElementById('projDeadline').value,
      skill_ids: selectedSkills,
      requirements: reqNote ? [reqNote] : []
    });
    closeModal();
    await loadCoreData();
    renderView();
    showToast('Project published.');
  } catch (err) {
    showToast(err.message);
  }
}

function openAddFreelancerSkillModal() {
  openModal(`
    <h2 style="margin-bottom:14px;">Add AI Skill to Your Profile</h2>
    <form onsubmit="handleAddFreelancerSkill(event)">
      <div class="form-group">
        <label>Select AI Skill</label>
        <select id="pickSkillId">
          ${state.catalog.skills.map(s => `<option value="${s.Skill_ID}">${escapeHtml(s.Skill_Name)}</option>`).join('')}
        </select>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn-outline" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn-primary">Add Skill</button>
      </div>
    </form>
  `);
}

async function handleAddFreelancerSkill(e) {
  e.preventDefault();
  try {
    const res = await API.addFreelancerSkill(Number(document.getElementById('pickSkillId').value));
    closeModal();
    await loadCoreData();
    renderView();
    showToast(res.message);
  } catch (err) {
    showToast(err.message);
  }
}

function openAddFreelancerServiceModal() {
  openModal(`
    <h2 style="margin-bottom:14px;">Offer an AI Service</h2>
    <form onsubmit="handleAddFreelancerService(event)">
      <div class="form-group">
        <label>Select AI Service</label>
        <select id="pickServiceId">
          ${state.catalog.services.map(s => `<option value="${s.AI_Service_ID}">${escapeHtml(s.Service_Name)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Your Service Fee (USD)</label>
        <input id="pickServiceFee" type="number" min="50" step="0.01" required value="2200">
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn-outline" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn-primary">Publish Service</button>
      </div>
    </form>
  `);
}

async function handleAddFreelancerService(e) {
  e.preventDefault();
  try {
    const res = await API.addFreelancerService({
      AI_Service_ID: Number(document.getElementById('pickServiceId').value),
      Service_Fee: Number(document.getElementById('pickServiceFee').value)
    });
    closeModal();
    await loadCoreData();
    renderView();
    showToast(res.message);
  } catch (err) {
    showToast(err.message);
  }
}

function openProposalModal(projectId) {
  const p = state.projects.find(item => item.Project_ID === projectId);
  openModal(`
    <h2 style="margin-bottom:6px;">Submit Proposal</h2>
    <p style="font-size:13px;color:var(--text-muted);margin-bottom:14px;">${escapeHtml(p.Title)} (Budget: ${fmtMoney(p.Budget)})</p>
    <form onsubmit="handleSubmitProposal(event, ${projectId})">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div class="form-group">
          <label>Proposed Budget (USD)</label>
          <input id="propBudget" type="number" min="50" required value="${p.Budget}" oninput="updateFeePreview()">
        </div>
        <div class="form-group">
          <label>Estimated Duration (Days)</label>
          <input id="propDuration" type="number" min="1" required value="14">
        </div>
      </div>
      <div class="fee-box">
        <div class="stat-row"><span>10% Platform Fee</span><strong id="feeAmt">${fmtMoney(p.Budget * 0.1)}</strong></div>
        <div class="stat-row"><span>Estimated Net Payout</span><strong style="color:var(--primary);" id="netAmt">${fmtMoney(p.Budget * 0.9)}</strong></div>
      </div>
      <div class="form-group">
        <label>Cover Letter</label>
        <textarea id="propLetter" rows="4" required placeholder="Explain your technical approach and timeline..."></textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn-outline" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn-primary">Send Proposal</button>
      </div>
    </form>
  `);
}

function updateFeePreview() {
  const bid = Number(document.getElementById('propBudget').value || 0);
  document.getElementById('feeAmt').textContent = fmtMoney(bid * 0.1);
  document.getElementById('netAmt').textContent = fmtMoney(bid * 0.9);
}

async function handleSubmitProposal(e, projectId) {
  e.preventDefault();
  try {
    const res = await API.submitProposal({
      Project_ID: projectId,
      Proposed_Budget: Number(document.getElementById('propBudget').value),
      Estimated_Duration: Number(document.getElementById('propDuration').value),
      Cover_Letter: document.getElementById('propLetter').value
    });
    closeModal();
    closeJobDrawer();
    await loadCoreData();
    renderView();
    showToast(res.message);
  } catch (err) {
    showToast(err.message);
  }
}

async function hireProposal(proposalId) {
  try {
    const res = await API.hireFreelancer(proposalId);
    closeJobDrawer();
    await loadCoreData();
    renderView();
    showToast(res.message);
  } catch (err) {
    showToast(err.message);
  }
}

function openPaymentModal(paymentId, amount, title) {
  openModal(`
    <h2 style="margin-bottom:8px;">Complete Assignment Payment</h2>
    <p style="font-size:13px;color:var(--text-muted);margin-bottom:16px;">${escapeHtml(title)} &bull; Amount: <strong>${fmtMoney(amount)}</strong></p>
    <form onsubmit="handleCompletePayment(event, ${paymentId})">
      <div class="form-group">
        <label>Payment Method</label>
        <select id="payMethod">
          <option value="Bank Transfer">Bank Transfer</option>
          <option value="Card">Card</option>
          <option value="Escrow">Escrow</option>
          <option value="Wire">Wire</option>
        </select>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn-outline" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn-primary">Release Payment</button>
      </div>
    </form>
  `);
}

async function handleCompletePayment(e, paymentId) {
  e.preventDefault();
  try {
    const res = await API.completePayment(paymentId, document.getElementById('payMethod').value);
    closeModal();
    await loadCoreData();
    renderView();
    showToast(res.message);
  } catch (err) {
    showToast(err.message);
  }
}

function openReviewModal(assignmentId, title) {
  openModal(`
    <h2 style="margin-bottom:8px;">Submit Assignment Review</h2>
    <p style="font-size:13px;color:var(--text-muted);margin-bottom:16px;">${escapeHtml(title)} (Reviewing as ${escapeHtml(state.user.role)})</p>
    <form onsubmit="handleSubmitReview(event, ${assignmentId})">
      <div class="form-group">
        <label>Rating</label>
        <select id="revRating">
          <option value="5">5 - Excellent</option>
          <option value="4">4 - Good</option>
          <option value="3">3 - Satisfactory</option>
          <option value="2">2 - Needs Improvement</option>
          <option value="1">1 - Poor</option>
        </select>
      </div>
      <div class="form-group">
        <label>Comment</label>
        <textarea id="revComment" rows="3" required placeholder="Write your feedback..."></textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn-outline" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn-primary">Submit Review</button>
      </div>
    </form>
  `);
}

async function handleSubmitReview(e, assignmentId) {
  e.preventDefault();
  try {
    const res = await API.submitReview({
      Assignment_ID: assignmentId,
      Rating: Number(document.getElementById('revRating').value),
      Comment: document.getElementById('revComment').value
    });
    closeModal();
    await loadCoreData();
    renderView();
    showToast(res.message);
  } catch (err) {
    showToast(err.message);
  }
}

async function handleAdminAddSkill(e) {
  e.preventDefault();
  try {
    const res = await API.addSkill({
      Skill_Name: document.getElementById('adminSkillName').value,
      Description: document.getElementById('adminSkillDesc').value
    });
    await loadCoreData();
    renderView();
    showToast(res.message);
  } catch (err) {
    showToast(err.message);
  }
}

async function handleAdminAddService(e) {
  e.preventDefault();
  try {
    const res = await API.addServiceCatalog({
      Service_Name: document.getElementById('adminServiceName').value,
      Description: document.getElementById('adminServiceDesc').value
    });
    await loadCoreData();
    renderView();
    showToast(res.message);
  } catch (err) {
    showToast(err.message);
  }
}

async function removeClient(id) {
  try {
    const res = await API.deleteClient(id);
    await loadCoreData();
    renderView();
    showToast(res.message);
  } catch (err) {
    showToast(err.message);
  }
}

async function removeFreelancer(id) {
  try {
    const res = await API.deleteFreelancer(id);
    await loadCoreData();
    renderView();
    showToast(res.message);
  } catch (err) {
    showToast(err.message);
  }
}

document.addEventListener('DOMContentLoaded', initApp);
