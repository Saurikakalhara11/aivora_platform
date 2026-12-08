const API_BASE = window.location.origin.startsWith('http')
  ? `${window.location.origin}/api`
  : 'http://localhost:3000/api';

function getAuthToken() {
  return localStorage.getItem('aivora_token');
}

function setAuthToken(token) {
  if (token) localStorage.setItem('aivora_token', token);
  else localStorage.removeItem('aivora_token');
}

async function apiRequest(endpoint, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Action could not be completed. Please check your input.');
  }
  return data;
}

const API = {
  checkHealth: () => apiRequest('/health'),
  login: (payload) => apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload) => apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => apiRequest('/auth/me'),

  getCatalog: () => apiRequest('/admin/catalog'),
  getProjects: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return apiRequest(`/projects${q ? `?${q}` : ''}`);
  },
  createProject: (payload) => apiRequest('/projects', { method: 'POST', body: JSON.stringify(payload) }),
  updateProjectStatus: (id, Status) => apiRequest(`/projects/${id}/status`, { method: 'PATCH', body: JSON.stringify({ Status }) }),

  getFreelancers: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return apiRequest(`/freelancers${q ? `?${q}` : ''}`);
  },
  getServices: () => apiRequest('/freelancers/services'),
  addFreelancerSkill: (Skill_ID) => apiRequest('/freelancers/skills', { method: 'POST', body: JSON.stringify({ Skill_ID }) }),
  addFreelancerService: (payload) => apiRequest('/freelancers/services', { method: 'POST', body: JSON.stringify(payload) }),

  getProposals: () => apiRequest('/proposals'),
  submitProposal: (payload) => apiRequest('/proposals', { method: 'POST', body: JSON.stringify(payload) }),
  hireFreelancer: (proposalId) => apiRequest(`/proposals/${proposalId}/hire`, { method: 'POST' }),

  getPayments: () => apiRequest('/payments'),
  completePayment: (paymentId, Payment_Method) => apiRequest(`/payments/${paymentId}/pay`, { method: 'PUT', body: JSON.stringify({ Payment_Method }) }),

  getReviews: () => apiRequest('/reviews'),
  submitReview: (payload) => apiRequest('/reviews', { method: 'POST', body: JSON.stringify(payload) }),

  getAdminOverview: () => apiRequest('/admin/overview'),
  addSkill: (payload) => apiRequest('/admin/skills', { method: 'POST', body: JSON.stringify(payload) }),
  addServiceCatalog: (payload) => apiRequest('/admin/services', { method: 'POST', body: JSON.stringify(payload) }),
  deleteClient: (id) => apiRequest(`/admin/clients/${id}`, { method: 'DELETE' }),
  deleteFreelancer: (id) => apiRequest(`/admin/freelancers/${id}`, { method: 'DELETE' }),

  getAnalytics: () => apiRequest('/reports/analytics')
};
