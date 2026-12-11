import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Play, Pause, Save, RotateCcw, ArrowLeft, Trash2, Download, Music, Type, Wand2, Plus, X } from 'lucide-react';
import './EditorPage.css';

const API_URL = import.meta.env.VITE_API_BASE_URL || window.location.origin;

// --- Waveform Component ---
const Waveform = ({ filename, type = "uploads", color = "#94a3b8", opacity = 0.5, samples = 100 }) => {
  const [peaks, setPeaks] = useState([]);
  const API_URL = import.meta.env.VITE_API_BASE_URL || window.location.origin;

  useEffect(() => {
    if (!filename) return;
    const fetchWaveform = async () => {
      try {
        const response = await fetch(`${API_URL}/api/video/waveform?filename=${filename}&type=${type}&samples=${samples}`, {
          headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        const data = await response.json();
        if (data.status) {
          setPeaks(data.peaks);
        }
      } catch (err) {
        console.error("Waveform fetch failed", err);
      }
    };
    fetchWaveform();
  }, [filename, type, samples, API_URL]);

  if (!peaks.length) return (
    <div className="waveform-loading">
      {[...Array(20)].map((_, i) => (
        <div key={i} className="wave-bar dummy" style={{ height: `${Math.random() * 40 + 10}%`, background: color }}></div>
      ))}
    </div>
  );

  return (
    <div className="waveform-real" style={{ opacity }}>
      {peaks.map((p, i) => (
        <div
          key={i}
          className="wave-bar"
          style={{
            height: `${Math.max(10, p * 100)}%`,
            backgroundColor: color
          }}
        ></div>
      ))}
    </div>
  );
};

const CanvasRuler = ({ duration, zoom, timelineWidth }) => {
  const canvasRef = useRef(null);

  const totalWidth = Math.max(duration * timelineWidth * zoom, 300);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const width = totalWidth;
    const height = 40;

    // Only resize if needed (avoids flicker)
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);

    ctx.strokeStyle = '#71717a';
    ctx.fillStyle = '#71717a';
    ctx.lineWidth = 1;
    ctx.font = '10px sans-serif';
    ctx.textBaseline = 'top';

    const pixelsPerSecond = timelineWidth * zoom;

    ctx.beginPath();
    for (let s = 0; s <= Math.ceil(duration); s++) {
      // Absolute x position — canvas scrolls naturally with the container
      const x = s * pixelsPerSecond;

      // Tall tick
      ctx.moveTo(x, 15);
      ctx.lineTo(x, height);

      const mins = Math.floor(s / 60);
      const secs = s % 60;
      const timeStr = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
      const textWidth = ctx.measureText(timeStr).width;
      ctx.fillText(timeStr, x - textWidth / 2 + 1, 2);

      // Sub-ticks
      const subTicks = zoom > 1 ? 10 : 5;
      for (let j = 1; j < subTicks; j++) {
        const subX = x + (j * (pixelsPerSecond / subTicks));
        ctx.moveTo(subX, height - 8);
        ctx.lineTo(subX, height);
      }
    }
    ctx.stroke();
  }, [duration, zoom, timelineWidth, totalWidth]);

  useEffect(() => { draw(); }, [draw]);

  return (
    <div style={{ height: '40px', borderBottom: '2px solid #e5e7eb', flexShrink: 0 }}>
      <canvas
        ref={canvasRef}
        style={{ display: 'block', height: '40px' }}
      />
    </div>
  );
};


function EditorPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const videoRef = useRef(null);

  const [editorData, setEditorData] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [audioSegments, setAudioSegments] = useState([]);
  const [zoom, setZoom] = useState(1);
  const [draggingId, setDraggingId] = useState(null);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragStartOffset, setDragStartOffset] = useState(0);
  const [playDubbedAudio, setPlayDubbedAudio] = useState(true);
  const [selectedSegment, setSelectedSegment] = useState(null);
  const [activeTab, setActiveTab] = useState('Audio');
  const [bgAudioFile, setBgAudioFile] = useState('');
  const [bgAudioVolume, setBgAudioVolume] = useState(0.5);
  const [speechVolume, setSpeechVolume] = useState(1.0);
  const [bgAudioFadeIn, setBgAudioFadeIn] = useState(0);
  const [bgAudioFadeOut, setBgAudioFadeOut] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);


  const [availableVoices, setAvailableVoices] = useState({});
  const [selectedVoice, setSelectedVoice] = useState(null); // Full voice object {name, gender, label}

  const audioRef = useRef(null);
  const bgAudioRef = useRef(null);

  const [exportProgress, setExportProgress] = useState(0);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [exportStatus, setExportStatus] = useState('processing'); // processing, completed, error
  const [finalVideoFile, setFinalVideoFile] = useState(null); // To store the path of the final video

  const timelineWidth = 100; // pixels per second at zoom 1

  useEffect(() => {
    const data = location.state;
    if (data) {
      setEditorData(data);
      setBgAudioFile(data.bg_audio_file || '');
      setBgAudioVolume(data.bg_audio_volume ?? 0.5);
      setBgAudioFadeOut(data.bg_audio_fade_out || 0);

      if (data.subtitle_style) {
      }

      if (data.selected_voice) {
        setSelectedVoice(data.selected_voice);
      }

      // Fetch all available voices from backend
      fetch(`${API_URL}/api/tts/voices`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      })
        .then(res => res.json())
        .then(vData => {
          if (vData.status) setAvailableVoices(vData.languages);
        }).catch(err => console.error("Failed to load voices", err));
      const segments = (data.subtitles || []).map((sub, idx) => ({
        id: idx,
        text: sub.text,
        startTime: parseTimeToSeconds(sub.startTime),
        endTime: parseTimeToSeconds(sub.endTime),
        duration: parseTimeToSeconds(sub.endTime) - parseTimeToSeconds(sub.startTime),
        offset: sub.timingOffset || 0,
        beforeGap: sub.beforeGap || 0,
        afterGap: sub.afterGap || 0,
        speed: sub.playbackSpeed || 1.0,
        audioFile: `tts_std_${idx}.wav`,
        originalStart: parseTimeToSeconds(sub.startTime)
      }));

      setAudioSegments(segments);
    } else {
      navigate('/');
    }
  }, [navigate, location.state]);

  const parseTimeToSeconds = (timeStr) => {
    const [h, m, sMs] = timeStr.split(':');
    const [s, ms] = sMs.split(',');
    return parseInt(h) * 3600 + parseInt(m) * 60 + parseInt(s) + parseInt(ms) / 1000;
  };

  const formatTime = (seconds) => {
    if (!seconds || isNaN(seconds)) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Custom drag handlers
  const handleMouseDown = (e, segmentId, currentOffset) => {
    setDraggingId(segmentId);
    setDragStartX(e.clientX);
    setDragStartOffset(currentOffset);
    e.preventDefault();
  };

  useEffect(() => {
    if (draggingId === null) return;

    const handleMouseMove = (e) => {
      const pixelsPerSecond = timelineWidth * zoom;
      const deltaX = e.clientX - dragStartX;
      const deltaTime = deltaX / pixelsPerSecond;
      const newOffset = dragStartOffset + deltaTime;

      setAudioSegments(prev => prev.map(seg =>
        seg.id === draggingId
          ? { ...seg, offset: newOffset }
          : seg
      ));
    };

    const handleMouseUp = () => {
      setDraggingId(null);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingId, dragStartX, dragStartOffset, zoom, timelineWidth]);

  // Timeline scrub/seek handlers
  const handleTimelineInteraction = (e) => {
    const timelineElement = document.querySelector('.timeline-container');
    if (!timelineElement || !videoRef.current) return;

    // Calculate exact time based on click/drag relative to the scrollable container
    const rect = timelineElement.getBoundingClientRect();
    const scrollLeft = timelineElement.scrollLeft;
    // X position relative to the left edge of the actual content
    const offsetX = e.clientX - rect.left + scrollLeft;

    const pixelsPerSecond = timelineWidth * zoom;
    let newTime = offsetX / pixelsPerSecond;

    // Clamp
    newTime = Math.max(0, Math.min(newTime, duration));

    videoRef.current.currentTime = newTime;
    if (audioRef.current && playDubbedAudio) {
      audioRef.current.currentTime = newTime;
    }
    if (bgAudioRef.current && bgAudioFile) {
      bgAudioRef.current.currentTime = newTime;
    }
  };

  const handleTimelineMouseDown = (e) => {
    // Only scrub if clicking the ruler or empty timeline background, not segments
    if (e.target.closest('.audio-segment-block') || e.target.closest('.play-overlay-btn')) return;

    handleTimelineInteraction(e);

    const handleMouseMove = (mouseEvent) => {
      handleTimelineInteraction(mouseEvent);
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleSave = async () => {
    if (!editorData) return;

    setIsSaving(true);

    try {
      // Update subtitles with new timing offsets and gap/speed parameters
      const updatedSubtitles = editorData.subtitles.map((sub, idx) => ({
        ...sub,
        timingOffset: audioSegments[idx].offset,
        beforeGap: audioSegments[idx].beforeGap,
        afterGap: audioSegments[idx].afterGap,
        playbackSpeed: audioSegments[idx].speed,
        speed: audioSegments[idx].speed
      }));

      // Regenerate audio with new timing
      const response = await fetch(`${API_URL}/api/tts/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-CSRF-Token': localStorage.getItem('csrfToken') || ''
        },
        body: JSON.stringify({
          subtitles: updatedSubtitles,
          videoDuration: duration,
          language: editorData.targetLanguage || 'ta',
          videoFile: editorData.videoFile,
          voiceName: selectedVoice?.name,
          ssmlGender: selectedVoice?.gender
        })
      });

      const data = await response.json();

      if (data.audioFile) {
        const newEditorData = {
          ...editorData,
          audioFile: data.audioFile,
          subtitles: updatedSubtitles
        };

        // Auto-save the new backend state via project endpoint
        fetch(`${API_URL}/api/projects`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            'Authorization': `Bearer ${localStorage.getItem('token')}`,
            'X-Requested-With': 'XMLHttpRequest',
            'X-CSRF-Token': localStorage.getItem('csrfToken') || ''
          },
          body: JSON.stringify({
            id: editorData.projectId,
            subtitles: updatedSubtitles,
            finalAudioFile: data.audioFile,
            bgAudioFile,
            bgAudioVolume,
            bgAudioFadeIn,
            bgAudioFadeOut,
            selectedVoice
          })
        }).catch(err => console.error("Editor Autosave failed", err));

        setEditorData(newEditorData);

        alert('✅ Timeline saved! Audio regenerated with new timing.');

        // Reload segments
        const segments = updatedSubtitles.map((sub, idx) => ({
          id: idx,
          text: sub.text,
          startTime: parseTimeToSeconds(sub.startTime),
          endTime: parseTimeToSeconds(sub.endTime),
          duration: parseTimeToSeconds(sub.endTime) - parseTimeToSeconds(sub.startTime),
          offset: sub.timingOffset || 0,
          audioFile: `tts_std_${idx}.wav`,
          originalStart: parseTimeToSeconds(sub.startTime)
        }));
        setAudioSegments(segments);
      }
    } catch (error) {
      console.error('Save failed:', error);
      alert('❌ Save failed. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };
  const handleExport = async () => {
    if (!editorData.videoFile) return;
    setIsExporting(true);
    setExportProgress(0);
    setShowProgressModal(true);
    setExportStatus('processing');
    setFinalVideoFile(null); // Reset any previous final video

    const jobId = editorData.videoFile.split('.')[0]; // Assuming videoFile is like 'jobId.mp4'
    let pollInterval;

    // Start polling progress
    pollInterval = setInterval(async () => {
      try {
        const res = await fetch(`${API_URL}/api/video/progress/${jobId}`);
        const data = await res.json();
        if (data.status) {
          setExportProgress(data.progress.percent);
          setExportStatus(data.progress.status);
          if (data.progress.status === 'completed' || data.progress.status === 'error') {
            clearInterval(pollInterval);
            if (data.progress.status === 'completed') {
              // Give a moment of 100% before closing or showing download
            }
          }
        }
      } catch (err) {
        console.error("Progress polling failed", err);
        clearInterval(pollInterval); // Stop polling on error
        setExportStatus('error');
      }
    }, 1000);

    try {
      const resp = await fetch(`${API_URL}/api/video/merge`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-CSRF-Token': localStorage.getItem('csrfToken') || ''
        },
        body: JSON.stringify({
          videoFile: editorData.videoFile,
          finalAudioFile: editorData.audioFile, // Use the generated audio file
          bgAudioFile,
          bgAudioVolume,
          bgAudioFadeIn,
          bgAudioFadeOut,
          videoDuration: duration
        })
      });
      const data = await resp.json();
      if (data.status) {
        // Immediately mark as completed — don't wait for polling
        // (FFmpeg often finishes before the first poll fires)
        clearInterval(pollInterval);
        setExportProgress(100);
        setExportStatus('completed');
        setFinalVideoFile(data.finalVideo);
      } else {
        clearInterval(pollInterval);
        alert("Export failed: " + (data.error || "Unknown error"));
        setExportStatus('error');
      }
    } catch (err) {
      console.error(err);
      alert("Export failed");
      setExportStatus('error');
      clearInterval(pollInterval); // Stop polling on network error
    } finally {
      setIsExporting(false);
    }
  };

  const togglePlayPause = () => {
    const video = videoRef.current;
    const audio = audioRef.current;
    const bgAudio = bgAudioRef.current;

    if (video) {
      if (isPlaying) {
        video.pause();
        if (audio && playDubbedAudio) audio.pause();
        if (bgAudio && bgAudioFile) bgAudio.pause();
      } else {
        if (playDubbedAudio && audio) {
          audio.currentTime = video.currentTime;
          audio.play();
        }
        if (bgAudio && bgAudioFile) {
          bgAudio.currentTime = video.currentTime;
          bgAudio.play();
        }
        video.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleStop = () => {
    const video = videoRef.current;
    const audio = audioRef.current;
    const bgAudio = bgAudioRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
      if (audio) { audio.pause(); audio.currentTime = 0; }
      if (bgAudio && bgAudioFile) { bgAudio.pause(); bgAudio.currentTime = 0; }
      setIsPlaying(false);
    }
  };

  const handleSkipToStart = () => {
    const video = videoRef.current;
    if (video) {
      video.currentTime = 0;
      if (audioRef.current) audioRef.current.currentTime = 0;
      if (bgAudioRef.current && bgAudioFile) bgAudioRef.current.currentTime = 0;
    }
  };

  const handleSkipToEnd = () => {
    const video = videoRef.current;
    if (video && duration) {
      video.currentTime = duration;
      if (audioRef.current) audioRef.current.currentTime = duration;
    }
  };

  const FRAME_DURATION = 1 / 30; // 30fps
  const stepFrame = (dir) => {
    const video = videoRef.current;
    if (video) {
      video.currentTime = Math.max(0, Math.min(duration, video.currentTime + dir * FRAME_DURATION));
      if (audioRef.current) audioRef.current.currentTime = video.currentTime;
    }
  };

  const toggleAudioMode = () => {
    const video = videoRef.current;
    const audio = audioRef.current;

    setPlayDubbedAudio(!playDubbedAudio);

    if (video && audio) {
      if (!playDubbedAudio) {
        // Switching to dubbed audio
        video.muted = true;
        if (isPlaying) {
          audio.currentTime = video.currentTime;
          audio.play();
        }
      } else {
        // Switching to video audio
        video.muted = false;
        audio.pause();
      }
    }
  };

  // Load BGM source only when file changes
  useEffect(() => {
    if (bgAudioRef.current && bgAudioFile) {
      bgAudioRef.current.load();
    }
  }, [bgAudioFile]);

  // Sync BGM volume independently (no reload!)
  useEffect(() => {
    if (bgAudioRef.current) {
      bgAudioRef.current.volume = bgAudioVolume;
    }
  }, [bgAudioVolume]);

  // Sync speech/dubbed audio volume
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = speechVolume;
    }
  }, [speechVolume]);

  const handleBgAudioUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('audio', file);

    try {
      const res = await fetch(`${API_URL}/api/upload/audio`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-CSRF-Token': localStorage.getItem('csrfToken') || ''
        },
        body: formData
      });
      const data = await res.json();
      if (data.status) {
        setBgAudioFile(data.filename);
        // Force an auto-save
        fetch(`${API_URL}/api/projects`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            'Authorization': `Bearer ${localStorage.getItem('token')}`,
            'X-Requested-With': 'XMLHttpRequest',
            'X-CSRF-Token': localStorage.getItem('csrfToken') || ''
          },
          body: JSON.stringify({
            id: editorData.projectId,
            bgAudioFile: data.filename,
            bgAudioVolume
          })
        }).catch(err => console.error(err));
      }
    } catch (err) {
      console.error(err);
      alert('Failed to upload background audio');
    }
  };

  const syncBgVolume = (vol) => {
    setBgAudioVolume(vol);
    // Silent auto-save
    fetch(`${API_URL}/api/projects`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        'Authorization': `Bearer ${localStorage.getItem('token')}`,
        'X-Requested-With': 'XMLHttpRequest',
        'X-CSRF-Token': localStorage.getItem('csrfToken') || ''
      },
      body: JSON.stringify({
        id: editorData.projectId,
        bgAudioFile,
        bgAudioVolume: vol
      })
    }).catch(err => console.error(err));
  };

  const resetOffset = (segmentId) => {
    setAudioSegments(prev => prev.map(seg =>
      seg.id === segmentId
        ? { ...seg, offset: 0, beforeGap: 0, afterGap: 0, speed: 1.0 }
        : seg
    ));
  };

  const updateSegmentParam = (segmentId, param, value) => {
    setAudioSegments(prev => prev.map(seg =>
      seg.id === segmentId
        ? { ...seg, [param]: value }
        : seg
    ));
  };

  const handleSegmentClick = (segmentId) => {
    setSelectedSegment(segmentId === selectedSegment ? null : segmentId);
  };

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      const handleTimeUpdate = () => setCurrentTime(video.currentTime);
      const handleLoadedMetadata = () => setDuration(video.duration);

      video.addEventListener('timeupdate', handleTimeUpdate);
      video.addEventListener('loadedmetadata', handleLoadedMetadata);

      return () => {
        video.removeEventListener('timeupdate', handleTimeUpdate);
        video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      };
    }
  }, [editorData]);


  if (!editorData) {
    return (
      <div className="editor-container">
        < div style={{ padding: '2rem', textAlign: 'center' }}>
          <h2>Loading editor...</h2>
        </div >
      </div >
    );
  }

  const pixelsPerSecond = timelineWidth * zoom;

  return (
    <div className="editor-container">
      {/* Top Navigation */}
      <div className="editor-nav">
        <button onClick={() => navigate('/')} className="back-button">
          <ArrowLeft className="icon-sm" />
          Back to Main
        </button>

        <div className="nav-actions">
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="btn-save"
          >
            {isSaving ? (
              <>
                <RotateCcw className="icon-sm icon-rotate" />
                Saving...
              </>
            ) : (
              <>
                <Save className="icon-sm" />
                Save Timeline
              </>
            )}
          </button>

          <button
            onClick={handleExport}
            disabled={isExporting}
            className="btn-export"
          >
            {isExporting ? (
              <>
                <RotateCcw className="icon-sm icon-rotate" />
                Exporting...
              </>
            ) : (
              <>
                <Download className="icon-sm" />
                Export Video
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Split Body */}
      <div className="editor-main-body">

        {/* Left Sidebar Icons */}
        <div className="editor-sidebar">
          <div
            className={`sidebar-item ${activeTab === 'Project' ? 'active' : ''}`}
            onClick={() => setActiveTab('Project')}
            title="Project Information"
          >
            📁
          </div>
          <div
            className={`sidebar-item ${activeTab === 'Audio' ? 'active' : ''}`}
            onClick={() => setActiveTab('Audio')}
            title="Audio Assets"
          >
            🎵
          </div>
          <div
            className={`sidebar-item ${activeTab === 'Effects' ? 'active' : ''}`}
            onClick={() => setActiveTab('Effects')}
            title="Video Effects"
          >
            ✨
          </div>
        </div>

        {/* Dynamic Sidebar Panel */}
        <div className="editor-sidebar-panel">
          <div className="panel-header">
            <h3>{activeTab}</h3>
          </div>

          <div className="panel-content">
            {activeTab === 'Project' && (
              <div className="project-tab">
                <div className="info-group">
                  <label>Project Name</label>
                  <div className="info-value">{editorData?.projectName || editorData?.name || 'Untitled'}</div>
                </div>
                <div className="info-group">
                  <label>Target Language</label>
                  <div className="info-value text-capitalize">{editorData?.language || editorData?.targetLanguage || '—'}</div>
                </div>
                <div className="info-group">
                  <label>Duration</label>
                  <div className="info-value">{duration.toFixed(1)}s</div>
                </div>
              </div>
            )}

            {activeTab === 'Audio' && (
              <div className="audio-tab">

                {/* Speech Volume */}
                <div className="asset-section">
                  <h4 className="audio-section-title">
                    <span>🎤</span> Speech Audio
                  </h4>
                  <div className="audio-vol-card">
                    <div className="volume-header">
                      <label>Volume</label>
                      <span className="volume-pcnt">{Math.round(speechVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0" max="1" step="0.05"
                      value={speechVolume}
                      onChange={(e) => setSpeechVolume(parseFloat(e.target.value))}
                      className="detail-slider speech-slider"
                    />
                    <div className="vol-min-max"><span>0%</span><span>100%</span></div>
                  </div>
                </div>

                {/* Background Music */}
                <div className="asset-section">
                  <h4 className="audio-section-title">
                    <span>🎵</span> Background Music
                  </h4>
                  <div className="bg-audio-config">
                    <input
                      type="file"
                      id="sidebarBgInput"
                      accept="audio/*"
                      onChange={handleBgAudioUpload}
                      style={{ display: 'none' }}
                    />
                    <label htmlFor="sidebarBgInput" className="bg-upload-zone">
                      {bgAudioFile ? (
                        <div className="asset-card active">
                          <span className="asset-icon">🎵</span>
                          <span className="asset-name">{bgAudioFile}</span>
                        </div>
                      ) : (
                        <div className="asset-upload-placeholder">
                          <span>+ Upload BGM</span>
                        </div>
                      )}
                    </label>

                    <div className="audio-vol-card" style={{ marginTop: '0.75rem' }}>
                      <div className="volume-header">
                        <label>Volume</label>
                        <span className="volume-pcnt">{Math.round(bgAudioVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0" max="1" step="0.05"
                        value={bgAudioVolume}
                        onChange={(e) => setBgAudioVolume(parseFloat(e.target.value))}
                        className="detail-slider bg-slider"
                      />
                      <div className="vol-min-max"><span>0%</span><span>100%</span></div>
                    </div>
                  </div>
                </div>

                {/* AI Voice Model */}
                <div className="asset-section">
                  <h4 className="audio-section-title"><span>🔊</span> AI Voice Model</h4>
                  <div className="voice-selector-container">
                    <select
                      className="voice-select-dropdown"
                      value={selectedVoice?.name || ''}
                      onChange={(e) => {
                        const voiceList = availableVoices[editorData?.language || editorData?.targetLanguage]?.voices || [];
                        const voiceObj = voiceList.find(v => v.name === e.target.value);
                        setSelectedVoice(voiceObj);
                      }}
                    >
                      <option value="">Default Voice</option>
                      {availableVoices[editorData?.language || editorData?.targetLanguage]?.voices?.map(v => (
                        <option key={v.name} value={v.name}>
                          {v.label} ({v.gender})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Segment List */}
                <div className="segment-list" style={{ marginTop: '1rem' }}>
                  {audioSegments.map((segment, idx) => (
                    <div
                      key={idx}
                      className={`segment-list-item ${selectedSegment === idx ? 'selected' : ''}`}
                      onClick={() => setSelectedSegment(idx)}
                    >
                      <div className="item-index">{idx + 1}</div>
                      <div className="item-text">{segment.text}</div>
                    </div>
                  ))}
                </div>

              </div>
            )}


            {activeTab === 'Effects' && (
              <div className="effects-tab">
                <div className="placeholder-msg">
                  🎬 AI Video Effects coming soon...
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Left/Center Video Canvas */}
        <div className="editor-video-canvas">
          <div className="video-preview-section">
            <div className="video-wrapper">
              <video
                ref={videoRef}
                className="video-player"
                muted={playDubbedAudio}
                onEnded={() => {
                  setIsPlaying(false);
                  if (audioRef.current) audioRef.current.pause();
                  if (bgAudioRef.current) bgAudioRef.current.pause();
                }}
              >
                {editorData?.videoFile && (
                  <source
                    src={`${API_URL}/uploads/${editorData.videoFile}`}
                    type="video/mp4"
                  />
                )}
              </video>

              {/* Hidden audio element for dubbed audio */}
              <audio
                ref={audioRef}
                style={{ display: 'none' }}
              >
                {editorData?.audioFile && (
                  <source
                    src={`${API_URL}/${editorData.audioFile}`}
                    type="audio/wav"
                  />
                )}
              </audio>

            </div>

            {/* Hidden Background Audio element */}
            <audio ref={bgAudioRef} loop>
              {bgAudioFile && (
                <source src={`${API_URL}/uploads/${bgAudioFile}`} type="audio/mpeg" />
              )}
            </audio>
          </div>
        </div>

        {/* Right Inspector Panel */}
        <div className="editor-inspector">
          {/* Detailed Inspector Title */}
          <div className="inspector-header">
            <h3>Inspector</h3>
            <p className="inspector-subtitle">Properties & Adjustments</p>
          </div>

          {/* BGM Detail Panel */}
          {selectedSegment === 'bg' && bgAudioFile ? (
            <div className="segment-detail-panel bg-detail-mode" style={{ marginBottom: 0 }}>
              <div className="detail-header">
                <h3>BGM Properties</h3>
                <button
                  onClick={() => setSelectedSegment(null)}
                  className="close-detail-btn"
                >
                  ✕
                </button>
              </div>

              <div className="detail-content">
                <div className="detail-text-preview">
                  <strong>Track:</strong> {bgAudioFile}
                </div>

                <div className="detail-controls-grid">
                  <div className="detail-control">
                    <label>
                      🔊 Volume
                      <span className="value-display">{Math.round(bgAudioVolume * 100)}%</span>
                    </label>
                    <input
                      type="range"
                      min="0" max="2" step="0.05"
                      value={bgAudioVolume}
                      onChange={(e) => syncBgVolume(parseFloat(e.target.value))}
                      className="detail-slider"
                    />
                  </div>

                  <div className="detail-control">
                    <label>
                      📉 Fade In
                      <span className="value-display">{bgAudioFadeIn}s</span>
                    </label>
                    <input
                      type="range"
                      min="0" max="5" step="0.5"
                      value={bgAudioFadeIn}
                      onChange={(e) => setBgAudioFadeIn(parseFloat(e.target.value))}
                      className="detail-slider fade-in-slider"
                    />
                  </div>

                  <div className="detail-control">
                    <label>
                      📈 Fade Out
                      <span className="value-display">{bgAudioFadeOut}s</span>
                    </label>
                    <input
                      type="range"
                      min="0" max="5" step="0.5"
                      value={bgAudioFadeOut}
                      onChange={(e) => setBgAudioFadeOut(parseFloat(e.target.value))}
                      className="detail-slider fade-out-slider"
                    />
                  </div>
                </div>

                <div className="detail-actions">
                  <button
                    onClick={() => {
                      setBgAudioFadeIn(0);
                      setBgAudioFadeOut(0);
                      syncBgVolume(0.5);
                    }}
                    className="btn-reset-params"
                  >
                    ↺ Reset BGM
                  </button>
                </div>
              </div>
            </div>
          ) : (selectedSegment !== null && audioSegments[selectedSegment]) ? (
            <div className="segment-detail-panel" style={{ marginBottom: 0 }}>
              <div className="detail-header">
                <h3>Timing & Speed</h3>
                <button
                  onClick={() => setSelectedSegment(null)}
                  className="close-detail-btn"
                >
                  ✕
                </button>
              </div>

              <div className="detail-content">
                <div className="detail-text-preview">
                  <strong>Editing Segment #{selectedSegment + 1}:</strong>
                  <p>{audioSegments[selectedSegment].text}</p>
                </div>

                <div className="detail-controls-grid">
                  <div className="detail-control">
                    <label>
                      ⏱ Before Gap
                      <span className="value-display">{audioSegments[selectedSegment].beforeGap.toFixed(1)}s</span>
                    </label>
                    <input
                      type="range"
                      min="0" max="5" step="0.1"
                      value={audioSegments[selectedSegment].beforeGap}
                      onChange={(e) => updateSegmentParam(selectedSegment, 'beforeGap', parseFloat(e.target.value))}
                      className="detail-slider"
                    />
                  </div>

                  <div className="detail-control">
                    <label>
                      ⏱ After Gap
                      <span className="value-display">{audioSegments[selectedSegment].afterGap.toFixed(1)}s</span>
                    </label>
                    <input
                      type="range"
                      min="0" max="5" step="0.1"
                      value={audioSegments[selectedSegment].afterGap}
                      onChange={(e) => updateSegmentParam(selectedSegment, 'afterGap', parseFloat(e.target.value))}
                      className="detail-slider"
                    />
                  </div>

                  <div className="detail-control">
                    <label>
                      ⚡ Speed
                      <span className="value-display">{audioSegments[selectedSegment].speed.toFixed(2)}x</span>
                    </label>
                    <input
                      type="range"
                      min="0.5" max="2.0" step="0.05"
                      value={audioSegments[selectedSegment].speed}
                      onChange={(e) => updateSegmentParam(selectedSegment, 'speed', parseFloat(e.target.value))}
                      className="detail-slider"
                    />
                  </div>
                </div>

                <div className="detail-actions">
                  <button
                    onClick={() => {
                      updateSegmentParam(selectedSegment, 'beforeGap', 0);
                      updateSegmentParam(selectedSegment, 'afterGap', 0);
                      updateSegmentParam(selectedSegment, 'speed', 1.0);
                    }}
                    className="btn-reset-params"
                  >
                    ↺ Reset All
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ color: '#94a3b8', textAlign: 'center', marginTop: '1rem', fontStyle: 'italic', fontSize: '0.9rem' }}>
              Select an audio clip in the timeline below to edit subtitles timing constraints.
            </div>
          )}
        </div>
      </div>

      {/* Timeline Editor */}
      <div className="timeline-editor">
        <div className="timeline-header-row">
          {/* Transport Controls */}
          <div className="transport-controls">
            {/* Skip to Start */}
            <button className="transport-btn" onClick={handleSkipToStart} title="Skip to Start">
              ⏮
            </button>
            {/* Step Backward */}
            <button className="transport-btn" onClick={() => stepFrame(-1)} title="Step Backward (1 Frame)">
              ⏪
            </button>
            {/* Play / Pause */}
            <button className="transport-btn transport-play" onClick={togglePlayPause} title={isPlaying ? 'Pause' : 'Play'}>
              {isPlaying ? <Pause size={18} /> : <Play size={18} />}
            </button>
            {/* Stop */}
            <button className="transport-btn" onClick={handleStop} title="Stop">
              ⏹
            </button>
            {/* Step Forward */}
            <button className="transport-btn" onClick={() => stepFrame(1)} title="Step Forward (1 Frame)">
              ⏩
            </button>
            {/* Skip to End */}
            <button className="transport-btn" onClick={handleSkipToEnd} title="Skip to End">
              ⏭
            </button>

            {/* Time Display */}
            <span className="transport-time">
              {formatTime(currentTime)} <span className="time-sep">/</span> {formatTime(duration)}
            </span>

            {/* Audio mode toggle */}
            <button
              onClick={toggleAudioMode}
              className={`transport-btn audio-mode-btn ${playDubbedAudio ? 'active' : ''}`}
              title={playDubbedAudio ? 'Playing Dubbed Audio — click to switch to Video Audio' : 'Playing Video Audio — click to switch to Dubbed Audio'}
            >
              {playDubbedAudio ? 'Translated Audio' : 'Orginal Audio'}
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="zoom-controls">
            <button onClick={() => setZoom(Math.max(0.5, zoom - 0.25))} className="zoom-btn" title="Zoom Out">−</button>
            <span className="zoom-level">{(zoom * 100).toFixed(0)}%</span>
            <button onClick={() => setZoom(Math.min(3, zoom + 0.25))} className="zoom-btn" title="Zoom In">+</button>
          </div>
        </div>

        {/* Segment Details are now rendered inside the Inspector panel above */}

        <div
          className="timeline-container"
          style={{ cursor: draggingId !== null ? 'grabbing' : 'text' }}
          onScroll={(e) => setScrollLeft(e.target.scrollLeft)}
          onMouseDown={handleTimelineMouseDown}
        >
          {/* Canvas Time Ruler — spacer matches track-label width so ruler aligns with content */}
          <div style={{ display: 'flex', marginBottom: '0' }}>
            <div style={{ width: '150px', flexShrink: 0, marginRight: '1rem' }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <CanvasRuler
                duration={duration}
                zoom={zoom}
                timelineWidth={timelineWidth}
              />
            </div>
          </div>

          {/* Video Track (Fixed) */}
          <div className="track-row">
            <div className="track-label">Video</div>
            <div className="track-content">
              <div
                className="video-track-bar"
                style={{ width: `${duration * pixelsPerSecond}px` }}
              >
                <div className="track-gradient"></div>
              </div>
            </div>
          </div>

          {/* Audio Segments Track (Draggable) */}
          <div className="track-row">
            <div className="track-label">Audio Segments</div>
            <div className="track-content">
              {audioSegments.map((segment) => (
                <div
                  key={segment.id}
                  className={`audio-segment-block ${draggingId === segment.id ? 'dragging' : ''} ${selectedSegment === segment.id ? 'selected' : ''}`}
                  style={{
                    left: `${(segment.originalStart + segment.offset) * pixelsPerSecond}px`,
                    width: `${segment.duration * pixelsPerSecond}px`,
                    cursor: draggingId === segment.id ? 'grabbing' : 'grab'
                  }}
                  onMouseDown={(e) => handleMouseDown(e, segment.id, segment.offset)}
                  onClick={(e) => {
                    if (!draggingId) {
                      e.stopPropagation();
                      handleSegmentClick(segment.id);
                    }
                  }}
                >
                  <div className="segment-header">
                    <span className="segment-index">#{segment.id + 1}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        resetOffset(segment.id);
                      }}
                      className="reset-btn"
                      title="Reset to original position"
                    >
                      ↺
                    </button>
                  </div>
                  <div className="segment-text">{segment.text.substring(0, 30)}...</div>
                  <div className="segment-time">
                    {formatTime(segment.originalStart + segment.offset)}
                    {segment.offset !== 0 && (
                      <span className="offset-badge">
                        {segment.offset > 0 ? '+' : ''}{segment.offset.toFixed(1)}s
                      </span>
                    )}
                  </div>
                  <div className="waveform-mini">
                    <Waveform filename={segment.audioFile} type="outputs" samples={50} color="#fff" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Background Audio Track */}
          <div className="track-row bg-music-track">
            <div className="track-label">Background Audio</div>
            <div className="track-content bg-track-area" onClick={() => setSelectedSegment('bg')}>
              {bgAudioFile && (
                <div
                  className={`bg-audio-timeline-block ${selectedSegment === 'bg' ? 'selected' : ''}`}
                  style={{
                    width: `${duration * pixelsPerSecond}px`,
                    opacity: bgAudioVolume > 0 ? 0.3 + (bgAudioVolume * 0.4) : 0.1
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSegment('bg');
                  }}
                >
                  <div className="bg-block-info">
                    <span className="bg-icon">🎼</span>
                    <span className="bg-name">{bgAudioFile}</span>
                  </div>
                  <div className="bg-waveform">
                    <Waveform filename={bgAudioFile} type="uploads" samples={150} color="#fff" opacity={0.3} />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Playhead */}
          <div
            className="playhead"
            style={{ left: `${166 + currentTime * pixelsPerSecond}px` }}
          >
            <div className="playhead-line"></div>
            <div className="playhead-handle"></div>
          </div>
        </div>
      </div>

      {/* Progress Modal */}
      {showProgressModal && (
        <div className="progress-modal-overlay">
          <div className="progress-modal-card">
            <h3>{exportStatus === 'completed' ? 'Export Complete' : exportStatus === 'error' ? 'Export Failed' : 'Rendering Video...'}</h3>
            <p>Combining video, dubbing, and background music. Please wait.</p>

            <div className="progress-bar-container">
              <div
                className={`progress-bar-fill ${exportStatus}`}
                style={{ width: `${exportProgress}%` }}
              >
                <span className="progress-text">{exportProgress.toFixed(0)}%</span>
              </div>
            </div>

            <div className="progress-modal-actions">
              {exportStatus === 'completed' && finalVideoFile && (
                <a
                  href={`${API_URL}/${finalVideoFile}`}
                  download="final_video.mp4"
                  className="btn-primary"
                  onClick={() => setShowProgressModal(false)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Download className="icon-sm" /> Download Video
                </a>
              )}
              {exportStatus === 'completed' && !finalVideoFile && (
                <button
                  className="btn-primary"
                  onClick={() => setShowProgressModal(false)}
                >
                  Close
                </button>
              )}
              {exportStatus === 'error' && (
                <button
                  className="btn-danger"
                  onClick={() => setShowProgressModal(false)}
                >
                  Dismiss
                </button>
              )}
              {exportStatus === 'processing' && (
                <button
                  className="btn-secondary"
                  onClick={() => setShowProgressModal(false)}
                >
                  Hide
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default EditorPage;