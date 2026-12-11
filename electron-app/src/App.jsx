import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Login from "./components/Login.jsx";
import Dashboard from './components/Dashboard.jsx';
import "./App.css";

const indianLanguages = [
  { code: "hi", label: "Hindi" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
  { code: "kn", label: "Kannada" },
  { code: "ml", label: "Malayalam" },
  { code: "mr", label: "Marathi" },
  { code: "bn", label: "Bengali" },
  { code: "gu", label: "Gujarati" },
  { code: "pa", label: "Punjabi" },
  { code: "ur", label: "Urdu" },
  { code: "or", label: "Odia" },
  { code: "as", label: "Assamese" },
];

const API_URL = import.meta.env.VITE_API_BASE_URL || window.location.origin;

function App() {
  const navigate = useNavigate();

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [view, setView] = useState('dashboard'); // 'dashboard' | 'wizard'
  const [projectId, setProjectId] = useState(null);
  const [projectName, setProjectName] = useState('');
  
  // Custom Modal State for New Project
  const [projectModal, setProjectModal] = useState({ isOpen: false, name: '' });

  const [file, setFile] = useState(null);
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [subtitles, setSubtitles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [language, setLanguage] = useState("");
  const [finalAudio, setFinalAudio] = useState("");
  const [finalVideo, setFinalVideo] = useState("");
  const [currentStep, setCurrentStep] = useState(1);
  const [showOriginal, setShowOriginal] = useState(false);

  // Check authentication on mount
  useEffect(() => {
    const authStatus = localStorage.getItem('isAuthenticated');
    if (authStatus === 'true') {
      setIsAuthenticated(true);
    }
  }, []);

  const handleLogin = () => {
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    localStorage.removeItem('isAuthenticated');
    localStorage.removeItem('token');
    localStorage.removeItem('email');
    setIsAuthenticated(false);
    setView('dashboard');
  };

  const openProjectModal = () => {
    setProjectModal({ isOpen: true, name: '' });
  };

  const closeProjectModal = () => {
    setProjectModal({ isOpen: false, name: '' });
  };

  const submitNewProject = async (e) => {
    e.preventDefault();
    const name = projectModal.name;
    if (!name) return;

    try {
      const res = await fetch(`${API_URL}/api/projects`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${localStorage.getItem('token')}`,
          "X-Requested-With": "XMLHttpRequest",
          "X-CSRF-Token": localStorage.getItem("csrfToken") || ""
        },
        body: JSON.stringify({ name })
      });
      const data = await res.json();
      if (res.ok) {
        setProjectId(data.projectId);
        setProjectName(name);
        setView('wizard');
        setCurrentStep(1);
        setFile(null);
        setUploadedFileName('');
        setLanguage('');
        setSubtitles([]);
        setFinalAudio('');
        setFinalVideo('');
        closeProjectModal();
      } else {
        alert(data.error || "Failed to create project");
      }
    } catch (err) {
      alert("Server error");
    }
  };

  const loadProject = async (id) => {
    try {
      const res = await fetch(`${API_URL}/api/projects/${id}`, {
        headers: { "Authorization": `Bearer ${localStorage.getItem('token')}` }
      });
      const data = await res.json();
      if (res.ok && data.project) {
        const p = data.project;
        // Resume directly into Editor if it has video and subtitles
        if (p.video_file && p.subtitles) {
          navigate('/editor', {
            state: {
              projectId: p.id,
              projectName: p.name,
              videoFile: p.video_file,
              audioFile: p.final_audio_file || '',
              subtitles: p.subtitles,
              language: p.target_language || 'hi'
            }
          });
        } else {
           // Provide basic resume in App.jsx if partially generated
           setProjectId(p.id);
           setProjectName(p.name);
           setUploadedFileName(p.video_file || '');
           setLanguage(p.target_language || '');
           setSubtitles(p.subtitles || []);
           setFinalAudio(p.final_audio_file || '');
           setFinalVideo(p.final_video_file || '');
           setView('wizard');
           if (p.final_video_file) setCurrentStep(5);
           else if (p.final_audio_file) setCurrentStep(4);
           else if (p.subtitles && p.subtitles.length > 0) setCurrentStep(3);
           else if (p.video_file) setCurrentStep(2);
           else setCurrentStep(1);
        }
      } else {
        alert(data.error || "Failed to load project");
      }
    } catch (err) {
      alert("Server error: " + err.message);
    }
  };

  const autoSaveProject = (payload) => {
    if (!projectId) return;
    fetch(`${API_URL}/api/projects`, {
      method: "POST", // The backend POST acts as upsert if 'id' is sent
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${localStorage.getItem('token')}`,
        "X-Requested-With": "XMLHttpRequest",
        "X-CSRF-Token": localStorage.getItem("csrfToken") || ""
      },
      body: JSON.stringify({ id: projectId, ...payload })
    }).catch(e => console.error("Autosave failed", e));
  };

  // Show login if not authenticated
  if (!isAuthenticated) {
    return <Login onLogin={handleLogin} />;
  }

  // 1️⃣ Upload video → Whisper SRT
  const uploadAndGenerate = async () => {
    if (!file) return alert("Select a video");

    setLoading(true);

    const formData = new FormData();
    formData.append("video", file);
    formData.append("projectId", projectId); // Pass projectId for server-side association

    const res = await fetch(`${API_URL}/api/video/process`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${localStorage.getItem('token')}`,
        "X-Requested-With": "XMLHttpRequest",
        "X-CSRF-Token": localStorage.getItem("csrfToken") || ""
      },
      body: formData
    });

    const data = await res.json();
    if (res.ok) {
      setUploadedFileName(data.videoFile || file.name);
      setSubtitles(data.subtitles || []);
      setFinalAudio("");
      setFinalVideo("");
      setCurrentStep(2);
      autoSaveProject({ videoFile: data.videoFile || file.name, subtitles: data.subtitles || [] });
    } else {
      alert(data.error || "Failed to process video");
    }
    setLoading(false);
  };

  // 2️⃣ Translate subtitles
  const translateSRT = async () => {
    if (!language) return alert("Select a language first");

    setLoading(true);

    const res = await fetch(`${API_URL}/api/translate/srt`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${localStorage.getItem('token')}`,
        "X-Requested-With": "XMLHttpRequest",
        "X-CSRF-Token": localStorage.getItem("csrfToken") || ""
      },
      body: JSON.stringify({ subtitles, language, projectId })
    });

    const data = await res.json();
    if (res.ok) {
      setSubtitles(data.subtitles || []);
      setCurrentStep(3);
      autoSaveProject({ targetLanguage: language, subtitles: data.subtitles || [] });
    } else {
      alert(data.error || "Failed to translate subtitles");
    }
    setLoading(false);
  };

  // 3️⃣ Generate Indian-language TTS audio
  const generateFinalAudio = async () => {
    if (!language) return alert("Select language first");

    setLoading(true);

    const last = subtitles[subtitles.length - 1];
    const videoElement = document.querySelector('video');
    const videoDuration = videoElement ? videoElement.duration : 0;

    const res = await fetch(`${API_URL}/api/tts/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${localStorage.getItem('token')}`,
        "X-Requested-With": "XMLHttpRequest",
        "X-CSRF-Token": localStorage.getItem("csrfToken") || ""
      },
      body: JSON.stringify({
        subtitles,
        language,
        videoDuration,
        videoFile: uploadedFileName,
        projectId
      })
    });

    const data = await res.json();
    if (res.ok) {
      setFinalAudio(data.audioFile);
      setCurrentStep(4);
      autoSaveProject({ subtitles, finalAudioFile: data.audioFile });
    } else {
      alert(data.error || "Failed to generate audio");
    }
    setLoading(false);
  };

  // 4️⃣ Merge final audio with video
  const mergeFinalVideo = async () => {
    if (!uploadedFileName) return alert("Video not uploaded");

    setLoading(true);

    const res = await fetch(`${API_URL}/api/video/merge`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${localStorage.getItem('token')}`,
        "X-Requested-With": "XMLHttpRequest",
        "X-CSRF-Token": localStorage.getItem("csrfToken") || ""
      },
      body: JSON.stringify({
        videoFile: uploadedFileName,
        projectId
      })
    });

    const data = await res.json();
    if (res.ok) {
      setFinalVideo(data.finalVideo);
      setCurrentStep(5);
      autoSaveProject({ finalVideoFile: data.finalVideo });
    } else {
      alert(data.error || "Failed to merge video");
    }
    setLoading(false);
  };

  const updateSubtitle = (i, key, value) => {
    const updated = [...subtitles];
    updated[i][key] = value;
    setSubtitles(updated);
    // Debounce autosave for subtitle edits
    // This is a simplified example, a real implementation would debounce
    autoSaveProject({ subtitles: updated });
  };

  const getProgressWidth = () => {
    return `${(currentStep - 1) * 25}%`;
  };

  if (view === 'dashboard') {
    return (
      <>
        <Dashboard
          onNewProject={openProjectModal}
          onLoadProject={loadProject}
          userEmail={localStorage.getItem('email')}
          onLogout={handleLogout}
        />

        {/* Embedded New Project Modal */}
        {projectModal.isOpen && (
          <div className="modal-overlay" onClick={closeProjectModal}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
              <h3>Create New Project</h3>
              <p>Enter a descriptive name for your video dubbing project:</p>
              <form onSubmit={submitNewProject}>
                <input
                  type="text"
                  placeholder="e.g. Q1 Marketing Ad - Tamil"
                  value={projectModal.name}
                  onChange={e => setProjectModal({ ...projectModal, name: e.target.value })}
                  autoFocus
                  required
                />
                <div className="modal-actions">
                  <button type="button" className="btn-cancel" onClick={closeProjectModal}>Cancel</button>
                  <button type="submit" className="btn-confirm">Create Project</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="app-container">
      {/* Navigation */}
      <nav className="app-nav">
        <div className="nav-content">
          <div className="brand">
            <button
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', display: 'flex', alignItems: 'center' }}
              onClick={() => setView('dashboard')}
            >
              <span style={{ fontSize: '24px', marginRight: '10px' }}>←</span>
              <div className="brand-text">
                <h1>AI Video Dubbing System</h1>
              </div>
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            {projectName && <div style={{ marginRight: '20px', color: '#4a5568', fontWeight: 'bold' }}>Project: {projectName}</div>}
            <button onClick={handleLogout} className="logout-btn">
              <span>→</span> Logout
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <div className="main-wrapper">
        {/* Progress Tracker */}
        <div className="progress-tracker">
          <div className="progress-steps">
            <div className={`step ${currentStep >= 1 ? 'active' : ''} ${currentStep > 1 ? 'completed' : ''}`}>
              <div className="step-circle">{currentStep > 1 ? '✓' : '1'}</div>
              <span className="step-label">Upload Video</span>
            </div>

            <div className={`step ${currentStep >= 2 ? 'active' : ''} ${currentStep > 2 ? 'completed' : ''}`}>
              <div className="step-circle">{currentStep > 2 ? '✓' : '2'}</div>
              <span className="step-label">Select Language</span>
            </div>

            <div className={`step ${currentStep >= 3 ? 'active' : ''} ${currentStep > 3 ? 'completed' : ''}`}>
              <div className="step-circle">{currentStep > 3 ? '✓' : '3'}</div>
              <span className="step-label">Edit Subtitles</span>
            </div>

            <div className={`step ${currentStep >= 4 ? 'active' : ''} ${currentStep > 4 ? 'completed' : ''}`}>
              <div className="step-circle">{currentStep > 4 ? '✓' : '4'}</div>
              <span className="step-label">Generate Audio</span>
            </div>

            <div className={`step ${currentStep >= 5 ? 'active' : ''}`}>
              <div className="step-circle">5</div>
              <span className="step-label">Final Video</span>
            </div>
          </div>
        </div>

        <div className="content-grid">
          {/* Step 1: Upload Video */}
          <div className="card">
            <div className="card-header">
              <div className="card-icon">📁</div>
              <div className="card-title-group">
                <h2>Upload Video File</h2>
                <p>Select a video file to start the dubbing process</p>
              </div>
            </div>

            <label className="upload-zone" htmlFor="video-upload">
              <input
                type="file"
                id="video-upload"
                className="upload-input"
                accept="video/*"
                onChange={(e) => setFile(e.target.files[0])}
              />
              <div className="upload-icon">🎥</div>
              <div className="upload-text">
                <h3>Drag and drop or click to browse</h3>
                <p>Supports MP4, AVI, MOV, and other formats</p>
              </div>
            </label>

            {file && (
              <div className="file-selected">
                <div className="file-icon">✅</div>
                <div className="file-info">
                  <h4>{file.name}</h4>
                  <p>Size: {(file.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
              </div>
            )}

            <div className="btn-group">
              <button onClick={uploadAndGenerate} disabled={!file || loading} className="btn btn-primary">
                <span>🚀</span> Generate Subtitles
              </button>
            </div>
          </div>

          {/* Step 2: Select Language */}
          {subtitles.length > 0 && (
            <div className="card">
              <div className="card-header">
                <div className="card-icon">🌐</div>
                <div className="card-title-group">
                  <h2>Select Target Language</h2>
                  <p>Choose the language for dubbing</p>
                </div>
              </div>

              <div className="language-grid">
                {indianLanguages.map((lang) => (
                  <div
                    key={lang.code}
                    onClick={() => setLanguage(lang.code)}
                    className={`language-card ${language === lang.code ? 'selected' : ''}`}
                  >
                    {lang.label}
                  </div>
                ))}
              </div>

              <div className="btn-group">
                <button onClick={translateSRT} disabled={!language || loading} className="btn btn-primary">
                  <span>🔄</span> Translate Subtitles
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Edit Subtitles */}
          {subtitles.length > 0 && (
            <div className="card">
              <div className="card-header">
                <div className="card-icon">✏️</div>
                <div className="card-title-group">
                  <h2>Edit Subtitles</h2>
                  <p>{subtitles.length} subtitle entries • Review and edit as needed</p>
                </div>
                {subtitles[0]?.originalText && (
                  <div className="view-toggle">
                    <button
                      className={`toggle-btn ${!showOriginal ? 'active' : ''}`}
                      onClick={() => setShowOriginal(false)}
                    >
                      Translated
                    </button>
                    <button
                      className={`toggle-btn ${showOriginal ? 'active' : ''}`}
                      onClick={() => setShowOriginal(true)}
                    >
                      Original
                    </button>
                  </div>
                )}
              </div>

              <div className="subtitle-editor">
                {subtitles.map((s, i) => (
                  <div key={i} className="subtitle-row">
                    <div className="subtitle-times">
                      <span className="time-badge">⏱ {s.startTime}</span>
                      <span className="time-badge">⏱ {s.endTime}</span>
                    </div>
                    <textarea
                      className={`subtitle-textarea ${showOriginal ? 'original-view' : ''}`}
                      value={showOriginal ? (s.originalText || s.text) : s.text}
                      onChange={(e) => !showOriginal && updateSubtitle(i, "text", e.target.value)}
                      readOnly={showOriginal}
                      placeholder="Enter subtitle text..."
                    />

                    {/* Audio Sync Controls */}
                    <div className="audio-sync-controls">
                      <div className="sync-control">
                        <label>
                          🕐 Timing Offset: <strong>{(s.timingOffset || 0).toFixed(1)}s</strong>
                        </label>
                        <input
                          type="range"
                          min="-2"
                          max="2"
                          step="0.1"
                          value={s.timingOffset || 0}
                          onChange={(e) => updateSubtitle(i, "timingOffset", parseFloat(e.target.value))}
                          className="sync-slider"
                        />
                        <div className="slider-labels">
                          <span>-2s (Earlier)</span>
                          <span>0s</span>
                          <span>+2s (Later)</span>
                        </div>
                      </div>

                      <div className="sync-control">
                        <label>
                          ⚡ Playback Speed: <strong>{(s.playbackSpeed || 1.0).toFixed(2)}x</strong>
                        </label>
                        <input
                          type="range"
                          min="0.5"
                          max="1.5"
                          step="0.05"
                          value={s.playbackSpeed || 1.0}
                          onChange={(e) => updateSubtitle(i, "playbackSpeed", parseFloat(e.target.value))}
                          className="sync-slider"
                        />
                        <div className="slider-labels">
                          <span>0.5x (Slow)</span>
                          <span>1.0x (Normal)</span>
                          <span>1.5x (Fast)</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 4: Generate Audio */}
          {subtitles.length > 0 && (
            <div className="card">
              <div className="card-header">
                <div className="card-icon">🎙️</div>
                <div className="card-title-group">
                  <h2>Generate Dubbed Audio</h2>
                  <p>Create voice-over in {language ? indianLanguages.find(l => l.code === language)?.label : 'selected language'}</p>
                </div>
              </div>

              <div className="btn-group">
                <button onClick={generateFinalAudio} disabled={!language || loading} className="btn btn-primary">
                  <span>🎤</span> Generate Audio
                </button>
              </div>

              {finalAudio && (
                <div className="media-preview">
                  <audio controls>
                    <source src={`${API_URL}/${finalAudio}`} type="audio/wav" />
                  </audio>
                </div>
              )}
            </div>
          )}

          {/* Step 5: Open Editor */}
          {finalAudio && (
            <div className="card">
              <div className="card-header">
                <div className="card-icon">🎬</div>
                <div className="card-title-group">
                  <h2>Open in Editor</h2>
                  <p>Fine-tune audio sync and export final video</p>
                </div>
              </div>

              <div className="btn-group">
                <button
                  onClick={() => {
                    navigate('/editor', {
                      state: {
                        projectId: projectId,
                        projectName: projectName,
                        videoFile: uploadedFileName,
                        audioFile: finalAudio,
                        subtitles: subtitles,
                        language: language
                      }
                    });
                  }}
                  className="btn btn-primary"
                >
                  <span>🎨</span> Open Editor
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Loading Overlay */}
      {loading && (
        <div className="loading-overlay">
          <div className="loading-card">
            <div className="spinner"></div>
            <div className="loading-text">Processing</div>
            <div className="loading-subtext">Please wait...</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
