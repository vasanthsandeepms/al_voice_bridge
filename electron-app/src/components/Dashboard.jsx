import { useState, useEffect } from 'react';
import companyLogo from '../assets/image.png';
import './Dashboard.css';

const API_URL = import.meta.env.VITE_API_BASE_URL || window.location.origin;

function Dashboard({ onNewProject, onLoadProject, userEmail, onLogout }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [shareModal, setShareModal] = useState({ isOpen: false, projectId: null, projectName: '', email: '', shares: [], sharesLoading: false });
  const [shareLoading, setShareLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all'); // 'all' | 'mine' | 'shared' | lang code
  const [sortOrder, setSortOrder] = useState('newest'); // 'newest' | 'oldest' | 'az' | 'za'

  const fetchProjects = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/api/projects`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load projects');
      setProjects(data.projects || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProjects(); }, []);

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    if (!window.confirm('Delete this project? This action cannot be undone.')) return;
    try {
      const res = await fetch(`${API_URL}/api/projects/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-CSRF-Token': localStorage.getItem('csrfToken') || ''
        }
      });
      if (res.ok) {
        setProjects(projects.filter(p => p.id !== id));
      } else {
        const data = await res.json();
        alert(data.error || 'Delete failed');
      }
    } catch (err) {
      console.error('Delete failed', err);
    }
  };

  const fetchShares = async (projectId) => {
    setShareModal(prev => ({ ...prev, sharesLoading: true }));
    try {
      const res = await fetch(`${API_URL}/api/projects/${projectId}/shares`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      const data = await res.json();
      setShareModal(prev => ({ ...prev, shares: data.shares || [], sharesLoading: false }));
    } catch {
      setShareModal(prev => ({ ...prev, sharesLoading: false }));
    }
  };

  const openShareModal = (e, project) => {
    e.stopPropagation();
    setShareModal({ isOpen: true, projectId: project.id, projectName: project.name, email: '', shares: [], sharesLoading: false });
    fetchShares(project.id);
  };

  const closeShareModal = () => setShareModal({ isOpen: false, projectId: null, projectName: '', email: '', shares: [], sharesLoading: false });

  const submitShare = async (e) => {
    e.preventDefault();
    if (!shareModal.email) return;
    setShareLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/projects/${shareModal.projectId}/share`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-CSRF-Token': localStorage.getItem('csrfToken') || ''
        },
        body: JSON.stringify({ targetEmail: shareModal.email })
      });
      const data = await res.json();
      if (res.ok) {
        setShareModal(prev => ({ ...prev, email: '' }));
        fetchShares(shareModal.projectId);
      } else {
        alert(data.error || 'Failed to share');
      }
    } catch {
      alert('Failed to share project');
    } finally {
      setShareLoading(false);
    }
  };

  const handleUnshare = async (userId) => {
    if (!window.confirm('Revoke access for this user?')) return;
    try {
      const res = await fetch(`${API_URL}/api/projects/${shareModal.projectId}/share/${userId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-CSRF-Token': localStorage.getItem('csrfToken') || ''
        }
      });
      if (res.ok) {
        fetchShares(shareModal.projectId);
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to revoke');
      }
    } catch {
      alert('Failed to revoke access');
    }
  };

  const ownedCount = projects.filter(p => !p.is_shared).length;
  const sharedCount = projects.filter(p => p.is_shared).length;
  const uniqueLangs = [...new Set(projects.map(p => p.target_language).filter(Boolean))];
  const languages = uniqueLangs.length;

  // ── Derived filtered + sorted list ──────────────────────
  const filteredProjects = projects
    .filter(p => {
      const q = searchQuery.trim().toLowerCase();
      if (q && !p.name?.toLowerCase().includes(q) && !(p.target_language || '').toLowerCase().includes(q)) return false;
      if (filterType === 'mine'   && p.is_shared)  return false;
      if (filterType === 'shared' && !p.is_shared) return false;
      if (filterType !== 'all' && filterType !== 'mine' && filterType !== 'shared') {
        if ((p.target_language || '') !== filterType) return false;
      }
      return true;
    }) 
    .sort((a, b) => {
      if (sortOrder === 'az')     return (a.name || '').localeCompare(b.name || '');
      if (sortOrder === 'za')     return (b.name || '').localeCompare(a.name || '');
      if (sortOrder === 'oldest') return new Date(a.updated_at) - new Date(b.updated_at);
      return new Date(b.updated_at) - new Date(a.updated_at); // newest
    });

  const getLangColor = (lang) => {
    const palette = ['#0066CC', '#0891b2', '#0284c7', '#1d4ed8', '#4f46e5', '#0369a1', '#0e7490'];
    let h = 0;
    for (const c of (lang || 'xx')) h = c.charCodeAt(0) + ((h << 5) - h);
    return palette[Math.abs(h) % palette.length];
  };

  const getLangInitial = (lang) => lang ? lang.slice(0, 2).toUpperCase() : '—';

  return (
    <div className="corp-root">

      {/* ── Top Navigation Bar ── */}
      <nav className="corp-topbar">
        <div className="corp-topbar-brand">
          <img src={companyLogo} alt="Ashok Leyland" className="corp-logo" />
          <div className="corp-brand-divider" />
          <div className="corp-app-identity">
            <span className="corp-app-name">AL-VoiceBridge</span>
            <span className="corp-app-dept">  </span>
          </div>
        </div>
        <div className="corp-topbar-right">
          <span className="corp-topbar-date">
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
          {userEmail && (
            <span className="corp-user-greeting">Hi, {userEmail}</span>
          )}
          {onLogout && (
            <button className="corp-logout-btn" onClick={onLogout} title="Logout">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              Logout
            </button>
          )}
          <button className="corp-new-btn" onClick={onNewProject}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            New Project
          </button>
        </div>
      </nav>

      {/* ── Page Body ── */}
      <main className="corp-body">

        {/* Page Title Row */}
        <div className="corp-page-header">
          <div>
            <h1 className="corp-page-title">Project Dashboard</h1>
            <p className="corp-page-breadcrumb">Home &rsaquo; Projects &rsaquo; All</p>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="corp-alert corp-alert--error">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            {error}
          </div>
        )}

        {/* Stats Panel */}
        {!loading && !error && (
          <div className="corp-stats-panel">
            <div className="corp-stat-card corp-stat-card--accent">
              <div className="corp-stat-icon">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                </svg>
              </div>
              <div>
                <div className="corp-stat-value">{projects.length}</div>
                <div className="corp-stat-label">Total Projects</div>
              </div>
            </div>
            <div className="corp-stat-card">
              <div className="corp-stat-icon corp-stat-icon--blue">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
                </svg>
              </div>
              <div>
                <div className="corp-stat-value">{ownedCount}</div>
                <div className="corp-stat-label">My Projects</div>
              </div>
            </div>
            <div className="corp-stat-card">
              <div className="corp-stat-icon corp-stat-icon--teal">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <div>
                <div className="corp-stat-value">{sharedCount}</div>
                <div className="corp-stat-label">Shared with Me</div>
              </div>
            </div>
            <div className="corp-stat-card">
              <div className="corp-stat-icon corp-stat-icon--indigo">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
              </div>
              <div>
                <div className="corp-stat-value">{languages}</div>
                <div className="corp-stat-label">Target Languages</div>
              </div>
            </div>
          </div>
        )}

        {/* Loading */}
        {loading ? (
          <div className="corp-loading">
            <div className="corp-spinner" />
            <p>Loading projects…</p>
          </div>
        ) : projects.length === 0 ? (

          /* Empty State */
          <div className="corp-empty">
            <div className="corp-empty-graphic">
              <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                <rect width="64" height="64" rx="16" fill="#EBF5FF" />
                <path d="M20 20h24v28H20z" rx="3" fill="#BFDBFE" strokeWidth="0" />
                <path d="M28 32h8M28 38h5" stroke="#0066CC" strokeWidth="2" strokeLinecap="round" />
                <path d="M36 14l8 8h-8V14z" fill="#0066CC" />
              </svg>
            </div>
            <h2>No Projects Found</h2>
            <p>You haven't created any dubbing projects yet. Start your first project to get going.</p>
            <button className="corp-new-btn" onClick={onNewProject}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              Create First Project
            </button>
          </div>

        ) : (

          /* Project Table / Grid */
          <>
            <div className="corp-section-header">
              <h2 className="corp-section-title">
                <span className="corp-section-bullet" />
                All Projects
              </h2>
              <span className="corp-count-badge">{filteredProjects.length} of {projects.length} project{projects.length !== 1 ? 's' : ''}</span>
            </div>

            {/* ── Search / Filter Toolbar ── */}
            <div className="corp-toolbar">
              {/* Search */}
              <div className="corp-search-wrap">
                <svg className="corp-search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  className="corp-search-input"
                  type="text"
                  placeholder="Search projects…"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button className="corp-search-clear" onClick={() => setSearchQuery('')} title="Clear">✕</button>
                )}
              </div>

              {/* Filter */}
              <select
                className="corp-filter-select"
                value={filterType}
                onChange={e => setFilterType(e.target.value)}
              >
                <option value="all">All Projects</option>
                <option value="mine">My Projects</option>
                <option value="shared">Shared with Me</option>
                {uniqueLangs.length > 0 && <option disabled>── By Language ──</option>}
                {uniqueLangs.map(lang => (
                  <option key={lang} value={lang}>{lang.toUpperCase()}</option>
                ))}
              </select>

              {/* Sort */}
              <select
                className="corp-filter-select"
                value={sortOrder}
                onChange={e => setSortOrder(e.target.value)}
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="az">A → Z</option>
                <option value="za">Z → A</option>
              </select>
            </div>

            {filteredProjects.length === 0 ? (
              <div className="corp-empty">
                <div className="corp-empty-graphic">
                  <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                    <rect width="64" height="64" rx="16" fill="#EBF5FF" />
                    <circle cx="28" cy="28" r="10" stroke="#0066CC" strokeWidth="2.5" fill="none" />
                    <line x1="35" y1="35" x2="46" y2="46" stroke="#0066CC" strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                </div>
                <h2>No Results Found</h2>
                <p>No projects match your search or filter. Try a different keyword.</p>
                <button className="corp-new-btn" onClick={() => { setSearchQuery(''); setFilterType('all'); }}>
                  Clear Filters
                </button>
              </div>
            ) : (
            <div className="corp-grid">
              {filteredProjects.map((p, idx) => (
                <div
                  key={p.id}
                  className={`corp-card ${p.is_shared ? 'corp-card--shared' : ''}`}
                  onClick={() => onLoadProject(p.id)}
                  style={{ animationDelay: `${idx * 50}ms` }}
                >
                  {/* Left accent bar */}
                  <div className="corp-card-bar" />

                  {/* Language Avatar */}
                  <div
                    className="corp-lang-badge"
                    style={{ background: getLangColor(p.target_language) }}
                  >
                    {getLangInitial(p.target_language)}
                  </div>

                  {/* Content */}
                  <div className="corp-card-body">
                    <div className="corp-card-row">
                      <h3 className="corp-card-title">{p.name}</h3>
                      {p.is_shared && <span className="corp-shared-chip">Shared</span>}
                    </div>
                    <div className="corp-card-meta">
                      {p.target_language && (
                        <span className="corp-meta-item">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" />
                            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                          </svg>
                          {p.target_language.toUpperCase()}
                        </span>
                      )}
                      <span className="corp-meta-item">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
                        </svg>
                        {new Date(p.updated_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="corp-card-actions" onClick={e => e.stopPropagation()}>
                    {!p.is_shared && (
                      <>
                        <button className="corp-action-btn" onClick={(e) => openShareModal(e, p)} title="Share">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                          </svg>
                          Share
                        </button>
                        <button className="corp-action-btn corp-action-btn--danger" onClick={(e) => handleDelete(e, p.id)} title="Delete">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6M9 6V4h6v2" />
                          </svg>
                          Delete
                        </button>
                      </>
                    )}
                    <button className="corp-open-btn" onClick={(e) => { e.stopPropagation(); onLoadProject(p.id); }}>
                      Open
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
            )}
          </>
        )}
      </main>

      {/* ── Footer ── */}
      <footer className="corp-footer">
        <img src={companyLogo} alt="Ashok Leyland" className="corp-footer-logo" />
        <span>© {new Date().getFullYear()} Ashok Leyland Ltd. · AI Video Dubbing System · Internal Use Only</span>
      </footer>

      {shareModal.isOpen && (
        <div className="corp-overlay" onClick={closeShareModal}>
          <div className="corp-modal corp-share-modal" onClick={e => e.stopPropagation()}>

            {/* Modal Header */}
            <div className="corp-modal-header">
              <div className="corp-modal-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0066CC" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                  <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                </svg>
              </div>
              <div>
                <h3>Manage Access</h3>
                <p className="corp-modal-subtext">{shareModal.projectName}</p>
              </div>
              <button className="corp-modal-x" onClick={closeShareModal}>✕</button>
            </div>

            {/* Existing Sharees */}
            <div className="corp-share-section">
              <h4 className="corp-share-section-title">People with access</h4>
              {shareModal.sharesLoading ? (
                <div className="corp-share-loading">
                  <div className="corp-spinner corp-spinner--sm" /> Loading…
                </div>
              ) : shareModal.shares.length === 0 ? (
                <div className="corp-share-empty">Not shared with anyone yet.</div>
              ) : (
                <ul className="corp-sharee-list">
                  {shareModal.shares.map(s => (
                    <li key={s.id} className="corp-sharee-item">
                      <div className="corp-sharee-avatar">{s.email[0].toUpperCase()}</div>
                      <div className="corp-sharee-info">
                        <span className="corp-sharee-email">{s.email}</span>
                        <span className="corp-sharee-date">Shared {new Date(s.shared_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                      </div>
                      <button
                        className="corp-revoke-btn"
                        onClick={() => handleUnshare(s.id)}
                        title="Revoke access"
                      >
                        Revoke
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Add New Share */}
            <div className="corp-share-divider" />
            <div className="corp-share-section">
              <h4 className="corp-share-section-title">Invite someone</h4>
              <form onSubmit={submitShare} className="corp-share-form">
                <input
                  type="email"
                  className="corp-field"
                  placeholder="colleague@ashokleyland.com"
                  value={shareModal.email}
                  onChange={e => setShareModal(prev => ({ ...prev, email: e.target.value }))}
                  autoFocus
                  required
                />
                <button type="submit" className="corp-btn-primary" disabled={shareLoading}>
                  {shareLoading ? 'Sending…' : 'Send Invite'}
                </button>
              </form>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}

export default Dashboard;
