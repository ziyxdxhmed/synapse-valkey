import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import SplashScreen from './SplashScreen';

// Payload Templates for quick testing
const PAYLOAD_TEMPLATES = [
  { text: '🎉 Hackathon Registration Approved!', type: 'success' },
  { text: '💬 Sarah sent you a new direct message', type: 'info' },
  { text: '⚠️ Database replication latency is high', type: 'warning' },
  { text: '🚨 CPU utilization exceeded 95% on worker-1', type: 'error' },
];

const VIEW_ORDER = ['gateway', 'publisher', 'settings'];

export default function App() {
  // Show splash only once per browser session
  const [showSplash, setShowSplash] = useState(
    () => !sessionStorage.getItem('synapse_intro_seen')
  );

  const handleSplashComplete = useCallback(() => {
    sessionStorage.setItem('synapse_intro_seen', '1');
    setShowSplash(false);
  }, []);

  // Navigation: 'gateway' | 'publisher' | 'settings'
  const [activeTab, setActiveTab] = useState('gateway');
  const [viewAnimKey, setViewAnimKey] = useState(0);
  const navDirectionRef = useRef('forward'); // 'forward' | 'backward'
  const prevTabRef = useRef('gateway');

  // Connection states
  const [inputUserId, setInputUserId] = useState('user_1');
  const [connectedUserId, setConnectedUserId] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [notificationsLog, setNotificationsLog] = useState([]);
  const [totalProcessedCount, setTotalProcessedCount] = useState(0);
  const [latency, setLatency] = useState(null);
  const [isMuted, setIsMuted] = useState(false);

  // Settings Configuration states
  const [toastPosition, setToastPosition] = useState('top-right');
  const [toastDuration, setToastDuration] = useState(5000);
  const [synthWaveform, setSynthWaveform] = useState('sine');
  const [backendUrl, setBackendUrl] = useState('http://localhost:5000');
  const [handshakeMode, setHandshakeMode] = useState('both'); // 'both' | 'query' | 'auth'

  // Filter and Trigger History states
  const [feedFilter, setFeedFilter] = useState('all');
  const [triggerHistory, setTriggerHistory] = useState([]);

  // Trigger Form states
  const [targetUserId, setTargetUserId] = useState('user_1');
  const [triggerMessage, setTriggerMessage] = useState('🎉 Hackathon Registration Approved!');
  const [triggerType, setTriggerType] = useState('auto'); // Default to auto-detect
  const [isSending, setIsSending] = useState(false);

  const socketRef = useRef(null);
  
  // Ref to handle stale state closure inside socket callbacks
  const isMutedRef = useRef(isMuted);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  // Web Audio Synth for notifications
  const playNotificationSound = (type) => {
    if (isMutedRef.current) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.type = synthWaveform;
      
      if (type === 'error') {
        osc.frequency.setValueAtTime(140, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
        
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.type = synthWaveform;
        osc2.frequency.setValueAtTime(120, ctx.currentTime + 0.18);
        gain2.gain.setValueAtTime(0.08, ctx.currentTime + 0.18);
        osc2.start(ctx.currentTime + 0.18);
        osc2.stop(ctx.currentTime + 0.35);
      } else if (type === 'warning') {
        osc.frequency.setValueAtTime(290, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
      } else if (type === 'success') {
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + 0.08);

        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.type = synthWaveform;
        osc2.frequency.setValueAtTime(650, ctx.currentTime + 0.1);
        gain2.gain.setValueAtTime(0.08, ctx.currentTime + 0.1);
        osc2.start(ctx.currentTime + 0.1);
        osc2.stop(ctx.currentTime + 0.2);
      } else {
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + 0.07);
      }
    } catch (e) {
      console.warn('Audio Context block active.', e);
    }
  };

  // Connect to the WebSocket Server
  const handleConnect = (e) => {
    if (e) e.preventDefault();
    if (!inputUserId.trim()) {
      toast.error('Please enter a valid User ID');
      return;
    }

    const userId = inputUserId.trim();

    if (socketRef.current) {
      socketRef.current.disconnect();
    }

    const socketOptions = {
      reconnectionAttempts: 5,
    };

    if (handshakeMode === 'query' || handshakeMode === 'both') {
      socketOptions.query = { userId };
    }
    if (handshakeMode === 'auth' || handshakeMode === 'both') {
      socketOptions.auth = { userId };
    }

    console.log(`Connecting socket to: ${backendUrl} using mode: ${handshakeMode}`);
    const socket = io(backendUrl, socketOptions);

    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
      setConnectedUserId(userId);
      toast.success(`Connected to WebSocket server as "${userId}"`);
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
      setConnectedUserId(null);
      setLatency(null);
      toast.info('Disconnected from WebSocket server');
    });

    socket.on('connect_error', (err) => {
      console.error('Connection error:', err);
      toast.error(`Connection failed: ${err.message}`);
      setIsConnected(false);
      setConnectedUserId(null);
      setLatency(null);
    });

    socket.on('notification', (data) => {
      playNotificationSound(data.type);

      const options = {
        position: toastPosition,
        autoClose: toastDuration,
        hideProgressBar: false,
        closeOnClick: true,
        pauseOnHover: true,
        draggable: true,
        theme: "dark",
      };

      const toastMessage = `${data.message}`;

      switch (data.type) {
        case 'success':
          toast.success(toastMessage, options);
          break;
        case 'warning':
          toast.warn(toastMessage, options);
          break;
        case 'error':
          toast.error(toastMessage, options);
          break;
        case 'info':
        default:
          toast.info(toastMessage, options);
          break;
      }

      setTotalProcessedCount(prev => prev + 1);

      setNotificationsLog((prev) => [
        {
          id: data.timestamp || Date.now(),
          message: data.message,
          type: data.type,
          timestamp: data.timestamp ? new Date(data.timestamp).toLocaleTimeString() : new Date().toLocaleTimeString(),
        },
        ...prev,
      ]);
    });
  };

  // Disconnect from the WebSocket Server
  const handleDisconnect = () => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setIsConnected(false);
    setConnectedUserId(null);
    setLatency(null);
  };

  // Reset settings to default
  const handleResetSettings = () => {
    setToastPosition('top-right');
    setToastDuration(5000);
    setSynthWaveform('sine');
    setBackendUrl('http://localhost:5000');
    setHandshakeMode('both');
    toast.success('Settings restored to default configurations');
  };

  // Select a preset template
  const handleSelectTemplate = (template) => {
    setTriggerMessage(template.text);
    setTriggerType('auto');
  };

  // Populate form fields from historical trigger click
  const handleSelectHistory = (historyItem) => {
    setTargetUserId(historyItem.targetUserId);
    setTriggerMessage(historyItem.message);
    setTriggerType(historyItem.type);
    toast.info('Populated form from history');
  };

  // Trigger API Handler
  const handleTriggerNotify = async (e) => {
    e.preventDefault();
    if (!targetUserId.trim() || !triggerMessage.trim()) {
      toast.error('Target User ID and message are required to trigger.');
      return;
    }

    setIsSending(true);
    const calculatedType = triggerType === 'auto' ? detectSeverity(triggerMessage) : triggerType;

    try {
      const response = await fetch(`${backendUrl}/api/notify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: targetUserId.trim(),
          message: triggerMessage.trim(),
          type: triggerType,
        }),
      });

      const result = await response.json();

      if (response.ok) {
        toast.success(`API: Triggered notification published to Redis!`);
        
        setTriggerHistory(prev => [
          {
            id: Date.now(),
            targetUserId: targetUserId.trim(),
            message: triggerMessage.trim(),
            type: calculatedType,
            timestamp: new Date().toLocaleTimeString(),
          },
          ...prev.slice(0, 4)
        ]);

        setTriggerMessage('');
      } else {
        toast.error(`API Error: ${result.error || 'Failed to send'}`);
      }
    } catch (err) {
      console.error('Trigger API Error:', err);
      toast.error('Unable to reach the Express backend server.');
    } finally {
      setIsSending(false);
    }
  };

  // Local helper to detect severity from text in real-time
  const detectSeverity = (message) => {
    const msg = (message || '').toLowerCase();
    const errorKeywords = ['error', 'danger', 'critical', 'failed', 'failure', 'unauthorized', 'crashed', 'broken', 'denied', 'exception', 'down', 'fatal', 'stop'];
    const warningKeywords = ['warning', 'warn', 'alert', 'latency', 'high', 'low', 'risk', 'exceeded', 'capacity', 'attention', 'pending', 'limit'];
    const successKeywords = ['success', 'approved', 'done', 'completed', 'passed', 'created', 'solved', 'verified', 'resolved', 'win', 'won', 'accepted', 'fixed', 'online'];

    if (errorKeywords.some(kw => msg.includes(kw))) return 'error';
    if (warningKeywords.some(kw => msg.includes(kw))) return 'warning';
    if (successKeywords.some(kw => msg.includes(kw))) return 'success';
    return 'info';
  };

  const currentDetectedSeverity = detectSeverity(triggerMessage);

  // Dynamic latency measurement loop
  useEffect(() => {
    if (!isConnected || !socketRef.current) {
      setLatency(null);
      return;
    }
    
    socketRef.current.emit('ping_latency', () => {
      setLatency(Date.now() - Date.now());
    });

    const interval = setInterval(() => {
      const start = Date.now();
      if (socketRef.current) {
        socketRef.current.emit('ping_latency', () => {
          setLatency(Date.now() - start);
        });
      }
    }, 4000);
    
    return () => clearInterval(interval);
  }, [isConnected]);

  // Cleanup socket on unmount
  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, []);

  // Filtered Notifications list
  const filteredLogs = notificationsLog.filter(log => {
    if (feedFilter === 'all') return true;
    return log.type === feedFilter;
  });

  // iOS-style directional navigation
  const navigateTo = (tab) => {
    if (tab === activeTab) return;
    const currentIdx = VIEW_ORDER.indexOf(activeTab);
    const nextIdx = VIEW_ORDER.indexOf(tab);
    navDirectionRef.current = nextIdx > currentIdx ? 'forward' : 'backward';
    prevTabRef.current = activeTab;
    setActiveTab(tab);
    setViewAnimKey(k => k + 1);
  };

  return (
    <>
      {/* Intro splash — shown once per session */}
      {showSplash && <SplashScreen onComplete={handleSplashComplete} />}

      <div className="app-layout">
      {/* Background glow effects */}
      <div className="glow-orb glow-orb-1"></div>
      <div className="glow-orb glow-orb-2"></div>
      <div className="glow-orb glow-orb-3"></div>

      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <svg style={{ width: '2.2rem', height: '2.2rem', fill: 'currentColor' }} viewBox="0 0 24 24">
              {/* Inner Synapse core nodes */}
              <circle cx="6" cy="12" r="1.5" fill="currentColor" />
              <circle cx="18" cy="12" r="1.5" fill="currentColor" />
              
              {/* Concentric neural connection rings */}
              <circle cx="6" cy="12" r="3.5" stroke="currentColor" strokeWidth="1.2" fill="none" opacity="0.8" />
              <circle cx="18" cy="12" r="3.5" stroke="currentColor" strokeWidth="1.2" fill="none" opacity="0.8" />
              <circle cx="6" cy="12" r="5.5" stroke="currentColor" strokeWidth="1" fill="none" opacity="0.3" />
              <circle cx="18" cy="12" r="5.5" stroke="currentColor" strokeWidth="1" fill="none" opacity="0.3" />
              
              {/* Connecting synaptical signal bridge */}
              <path d="M9.5 12h5" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 1.5" />
              <circle cx="12" cy="12" r="1.8" fill="currentColor" />
            </svg>
            SYNAPSE
          </div>
          <span className="sidebar-brand-subtitle">Real-Time Event Broker</span>
        </div>

        <nav style={{ flexGrow: 1 }}>
          <ul className="sidebar-menu">
            <li>
              <button 
                className={`sidebar-link ${activeTab === 'gateway' ? 'active' : ''}`}
                onClick={() => navigateTo('gateway')}
              >
                <svg style={{ width: '1.2rem', height: '1.2rem', fill: 'currentColor' }} viewBox="0 0 24 24">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" />
                </svg>
                Client Gateway
              </button>
            </li>
            <li>
              <button 
                className={`sidebar-link ${activeTab === 'publisher' ? 'active' : ''}`}
                onClick={() => navigateTo('publisher')}
              >
                <svg style={{ width: '1.2rem', height: '1.2rem', fill: 'currentColor' }} viewBox="0 0 24 24">
                  <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                </svg>
                Trigger Publisher
              </button>
            </li>
          </ul>
        </nav>
      </aside>

      {/* Main Canvas Area */}
      <main className="main-content">
        <header className="page-header">
          <div>
            <h2 className="page-title">
              {activeTab === 'gateway' && 'Client Gateway Portal'}
              {activeTab === 'publisher' && 'Trigger Publisher Panel'}
              {activeTab === 'settings' && 'App Preferences Settings'}
            </h2>
            <p className="page-subtitle">
              {activeTab === 'gateway' && 'Persistent WebSocket listener tracking incoming broadcasts mapped to your user ID.'}
              {activeTab === 'publisher' && 'Publish structured payloads directly to the Redis channels message broker.'}
              {activeTab === 'settings' && 'Customize toast alerts, Audio synthesizer shapes, and service endpoint URLs.'}
            </p>
          </div>

          {/* Top Right Action Controls - Circle Format */}
          <div className="control-header-actions">
            {/* Audio Alert Toggle */}
            <button 
              className={`icon-circle-btn ${isMuted ? 'active' : ''}`} 
              onClick={() => setIsMuted(!isMuted)}
              title={isMuted ? "Unmute Audio Alerts" : "Mute Audio Alerts"}
            >
              {isMuted ? (
                <svg style={{ width: '1.2rem', height: '1.2rem', fill: 'currentColor' }} viewBox="0 0 24 24">
                  <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM19 12c0 3.28-2.13 6.07-5 7.14v2.01c3.98-1.12 7-4.73 7-8.75s-3.02-7.63-7-8.75v2.01c2.87 1.07 5 3.86 5 7.14zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.03c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73 4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
                </svg>
              ) : (
                <svg style={{ width: '1.2rem', height: '1.2rem', fill: 'currentColor' }} viewBox="0 0 24 24">
                  <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
                </svg>
              )}
            </button>

            {/* Dashboard Settings Toggle */}
            <button 
              className={`icon-circle-btn ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => navigateTo(activeTab === 'settings' ? 'gateway' : 'settings')}
              title="Dashboard Settings"
            >
              <svg style={{ width: '1.2rem', height: '1.2rem', fill: 'currentColor' }} viewBox="0 0 24 24">
                <path d="M19.43 12.98c.04-.32.07-.64.07-.98s-.03-.66-.07-.98l2.11-1.65c.19-.15.24-.42.12-.64l-2-3.46c-.12-.22-.39-.3-.61-.22l-2.49 1c-.52-.4-1.08-.73-1.69-.98l-.38-2.65C14.46 2.18 14.25 2 14 2h-4c-.25 0-.46.18-.49.42l-.38 2.65c-.61.25-1.17.59-1.69.98l-2.49-1c-.23-.09-.49 0-.61.22l-2 3.46c-.13.22-.07.49.12.64l2.11 1.65c-.04.32-.07.65-.07.98s.03.66.07.98l-2.11 1.65c-.19.15-.24.42-.12.64l2 3.46c.12.22.39.3.61.22l2.49-1c.52.4 1.08.73 1.69.98l.38 2.65c.03.24.24.42.49.42h4c.25 0 .46-.18.49-.42l.38-2.65c.61-.25 1.17-.59 1.69-.98l2.49 1c.23.09.49 0 .61-.22l2-3.46c.12-.22.07-.49-.12-.64l-2.11-1.65zM12 15.5c-1.93 0-3.5-1.57-3.5-3.5s1.57-3.5 3.5-3.5 3.5 1.57 3.5 3.5-1.57 3.5-3.5 3.5z" />
              </svg>
            </button>
          </div>
        </header>

        {/* Global Statistics Banner */}
        <section className="stats-container">
          <div className="stat-card">
            <div className={`stat-value ${isConnected ? 'highlight-green' : ''}`}>
              {isConnected ? 'ONLINE' : 'OFFLINE'}
            </div>
            <div className="stat-label">Client Gateway</div>
          </div>
          
          <div className="stat-card">
            <div className={`stat-value ${totalProcessedCount > 0 ? 'highlight-pink' : ''}`}>
              {totalProcessedCount}
            </div>
            <div className="stat-label">Notifications Received</div>
          </div>

          <div className="stat-card">
            <div className={`stat-value ${latency !== null ? 'highlight-blue' : ''}`}>
              {latency !== null ? `${latency} ms` : '--'}
            </div>
            <div className="stat-label">Broker Latency</div>
          </div>

          <div className="stat-card">
            <div className="stat-value" style={{ fontSize: '1.15rem', paddingTop: '0.85rem', paddingBottom: '0.2rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {backendUrl.replace('http://', '').replace('https://', '')}
            </div>
            <div className="stat-label">Broker Host</div>
          </div>
        </section>

        {/* Active Content view routing */}
        <div style={{ display: 'flex', width: '100%', flexGrow: 1, overflow: 'hidden', position: 'relative' }}>
          <div
            key={viewAnimKey}
            className={`view-transition-wrapper ${navDirectionRef.current === 'forward' ? 'slide-in-forward' : 'slide-in-backward'}`}
            style={{ width: '100%', display: 'flex' }}
          >
          {activeTab === 'gateway' && (
            <section className="glass-card">
              <h3 className="card-title">
                <svg style={{ width: '1.2rem', height: '1.2rem', fill: 'currentColor' }} viewBox="0 0 24 24">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
                </svg>
                Connection Config
              </h3>

              {!isConnected ? (
                <form onSubmit={handleConnect}>
                  <div className="form-group">
                    <label htmlFor="userIdInput">Connect as User ID</label>
                    <input
                      id="userIdInput"
                      type="text"
                      className="input-field"
                      value={inputUserId}
                      onChange={(e) => setInputUserId(e.target.value)}
                      placeholder="e.g. user_abc123"
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    Connect Session
                  </button>
                </form>
              ) : (
                <div style={{ marginBottom: '1.5rem' }}>
                  <div style={{ background: 'rgba(255,255,255,0.02)', borderRadius: 'var(--radius-sm)', padding: '1.25rem', marginBottom: '1.5rem', border: '1px solid var(--border-color)' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'block', textTransform: 'uppercase', fontWeight: '800', letterSpacing: '0.05em', marginBottom: '0.3rem' }}>Active Connection Identity</span>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontFamily: 'monospace', fontSize: '1.2rem', color: 'var(--primary)', fontWeight: '700' }}>{connectedUserId}</span>
                      <div className="status-badge" style={{ padding: '0.25rem 0.75rem' }}>
                        <span className="status-dot connected"></span>
                        <span style={{ fontSize: '0.75rem' }}>Connected</span>
                      </div>
                    </div>
                  </div>
                  <button onClick={handleDisconnect} className="btn btn-danger">
                    Disconnect Session
                  </button>
                </div>
              )}

              {/* Local notification receipt log */}
              <div style={{ marginTop: '2.5rem' }}>
                <h3 style={{ fontSize: '0.85rem', fontWeight: '800', color: 'var(--text-secondary)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Real-Time Feed Inbox
                </h3>

                {/* Filter pills */}
                <div className="filter-tabs">
                  {['all', 'success', 'info', 'warning', 'error'].map(f => (
                    <button
                      key={f}
                      className={`filter-tab ${feedFilter === f ? 'active' : ''}`}
                      onClick={() => setFeedFilter(f)}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                <div className="notifications-log">
                  {filteredLogs.length === 0 ? (
                    <div className="empty-state">
                      <svg style={{ width: '2.5rem', height: '2.5rem', fill: 'currentColor', opacity: 0.15, marginBottom: '0.75rem' }} viewBox="0 0 24 24">
                        <path d="M18 16v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2zm-2 1H8v-6c0-2.48 1.51-4.5 4-4.5s4 2.02 4 4.5v6z" />
                      </svg>
                      <span>No alerts match this filter. Connect the socket and trigger events!</span>
                    </div>
                  ) : (
                    filteredLogs.map((log) => (
                      <div key={log.id} className={`log-item ${log.type}`}>
                        <div className="log-meta">
                          <span className={`log-type ${log.type}`}>{log.type}</span>
                          <span className="log-time">{log.timestamp}</span>
                        </div>
                        <p className="log-msg">{log.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          )}

          {activeTab === 'publisher' && (
            <section className="glass-card">
              <h3 className="card-title">
                <svg style={{ width: '1.2rem', height: '1.2rem', fill: 'currentColor' }} viewBox="0 0 24 24">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
                </svg>
                API Publisher Form
              </h3>

              <form onSubmit={handleTriggerNotify}>
                <div className="form-group">
                  <label htmlFor="targetUserIdInput">Target Destination ID</label>
                  <input
                    id="targetUserIdInput"
                    type="text"
                    className="input-field"
                    value={targetUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    placeholder="e.g. user_abc123"
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="triggerMessageInput">Notification Message</label>
                  <input
                    id="triggerMessageInput"
                    type="text"
                    className="input-field"
                    value={triggerMessage}
                    onChange={(e) => setTriggerMessage(e.target.value)}
                    placeholder="Type dynamic alert content..."
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                  <label>Quick Payload Templates</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {PAYLOAD_TEMPLATES.map((tmpl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectTemplate(tmpl)}
                        style={{
                          background: 'rgba(255, 255, 255, 0.02)',
                          border: '1px solid rgba(255, 255, 255, 0.05)',
                          borderRadius: '8px',
                          padding: '0.35rem 0.65rem',
                          color: 'var(--text-secondary)',
                          fontSize: '0.75rem',
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => {
                          e.target.style.background = 'rgba(255, 255, 255, 0.06)';
                          e.target.style.borderColor = 'rgba(255, 255, 255, 0.1)';
                        }}
                        onMouseLeave={(e) => {
                          e.target.style.background = 'rgba(255, 255, 255, 0.02)';
                          e.target.style.borderColor = 'rgba(255, 255, 255, 0.05)';
                        }}
                      >
                        {tmpl.text.substring(0, 20)}...
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="triggerTypeSelect">Priority Severity</label>
                  <select
                    id="triggerTypeSelect"
                    className="select-field"
                    value={triggerType}
                    onChange={(e) => setTriggerType(e.target.value)}
                  >
                    <option value="auto">✨ Auto-Detect from Content</option>
                    <option value="success">Success (Green)</option>
                    <option value="info">Info (Blue)</option>
                    <option value="warning">Warning (Yellow)</option>
                    <option value="error">Error (Red)</option>
                  </select>
                  
                  {triggerType === 'auto' && (
                    <div style={{ marginTop: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Live Classification:</span>
                      <span className={`log-type ${currentDetectedSeverity}`} style={{ fontWeight: '800', textTransform: 'uppercase', fontSize: '0.75rem' }}>
                        {currentDetectedSeverity}
                      </span>
                    </div>
                  )}
                </div>

                <button type="submit" disabled={isSending} className="btn btn-primary">
                  {isSending ? (
                    <span>Publishing Event...</span>
                  ) : (
                    <>
                      <svg style={{ width: '1.2rem', height: '1.2rem', fill: 'currentColor' }} viewBox="0 0 24 24">
                        <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                      </svg>
                      <span>Publish to Redis Broker</span>
                    </>
                  )}
                </button>
              </form>

              {/* Publisher Trigger History log */}
              {triggerHistory.length > 0 && (
                <div className="history-container">
                  <h3 style={{ fontSize: '0.8rem', fontWeight: '800', color: 'var(--text-secondary)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Recent Sent Events (Click to Re-fill)
                  </h3>
                  <div className="history-list">
                    {triggerHistory.map((hist) => (
                      <div key={hist.id} className="history-card" onClick={() => handleSelectHistory(hist)}>
                        <span className="history-card-text">{hist.message}</span>
                        <div className="history-card-meta">
                          <span style={{ fontFamily: 'monospace', color: 'var(--accent-pink)' }}>To: {hist.targetUserId}</span>
                          <span className={`log-type ${hist.type}`}>{hist.type}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {activeTab === 'settings' && (
            <section className="glass-card" style={{ animation: 'slideUp 0.4s ease-out' }}>
              <h3 className="card-title">
                <svg style={{ width: '1.2rem', height: '1.2rem', fill: 'currentColor' }} viewBox="0 0 24 24">
                  <path d="M19.43 12.98c.04-.32.07-.64.07-.98s-.03-.66-.07-.98l2.11-1.65c.19-.15.24-.42.12-.64l-2-3.46c-.12-.22-.39-.3-.61-.22l-2.49 1c-.52-.4-1.08-.73-1.69-.98l-.38-2.65C14.46 2.18 14.25 2 14 2h-4c-.25 0-.46.18-.49.42l-.38 2.65c-.61.25-1.17.59-1.69.98l-2.49-1c-.23-.09-.49 0-.61.22l-2 3.46c-.13.22-.07.49.12.64l2.11 1.65c-.04.32-.07.65-.07.98s.03.66.07.98l-2.11 1.65c-.19.15-.24.42-.12.64l2 3.46c.12.22.39.3.61.22l2.49-1c.52.4 1.08.73 1.69.98l.38 2.65c.03.24.24.42.49.42h4c.25 0 .46-.18.49-.42l.38-2.65c.61-.25 1.17-.59 1.69-.98l2.49 1c.23.09.49 0 .61-.22l2-3.46c.12-.22.07-.49-.12-.64l-2.11-1.65zM12 15.5c-1.93 0-3.5-1.57-3.5-3.5s1.57-3.5 3.5-3.5 3.5 1.57 3.5 3.5-1.57 3.5-3.5 3.5z" />
                </svg>
                Preferences Configurations
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1.5rem' }}>
                  
                  {/* Slider: Toast Auto-Close duration */}
                  <div className="form-group" style={{ margin: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                      <label style={{ margin: 0 }}>Toast Display Duration</label>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-primary)', fontWeight: 'bold' }}>
                        {(toastDuration / 1000).toFixed(1)} Seconds
                      </span>
                    </div>
                    <input 
                      type="range" 
                      min="1000" 
                      max="15000" 
                      step="500"
                      value={toastDuration}
                      onChange={(e) => setToastDuration(Number(e.target.value))}
                      style={{ 
                        width: '100%', 
                        accentColor: '#ffffff',
                        background: '#262626',
                        height: '6px',
                        borderRadius: '3px',
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    />
                  </div>

                  {/* Select: Toast placement */}
                  <div className="form-group" style={{ margin: 0 }}>
                    <label htmlFor="toastPosSelect">Toast Notification Position</label>
                    <select
                      id="toastPosSelect"
                      className="select-field"
                      value={toastPosition}
                      onChange={(e) => setToastPosition(e.target.value)}
                    >
                      <option value="top-right">Top Right (Default)</option>
                      <option value="top-left">Top Left</option>
                      <option value="bottom-right">Bottom Right</option>
                      <option value="bottom-left">Bottom Left</option>
                    </select>
                  </div>

                  {/* Select: Synth Waveform */}
                  <div className="form-group" style={{ margin: 0 }}>
                    <label htmlFor="synthWaveSelect">Auditory Alert Synthesizer Waveform</label>
                    <select
                      id="synthWaveSelect"
                      className="select-field"
                      value={synthWaveform}
                      onChange={(e) => setSynthWaveform(e.target.value)}
                    >
                      <option value="sine">Sine Wave (Pure Clean Tone)</option>
                      <option value="triangle">Triangle Wave (Warm Flute-Like)</option>
                      <option value="sawtooth">Sawtooth Wave (Retro Retro Buzz)</option>
                      <option value="square">Square Wave (Vintage Bleep)</option>
                    </select>
                  </div>

                  {/* Input: Base Backend Port URL */}
                  <div className="form-group" style={{ margin: 0 }}>
                    <label htmlFor="backendUrlInput">Express Notification Host URL</label>
                    <input
                      id="backendUrlInput"
                      type="text"
                      className="input-field"
                      value={backendUrl}
                      onChange={(e) => setBackendUrl(e.target.value)}
                      placeholder="e.g. http://localhost:5000"
                      required
                    />
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.4rem', display: 'block' }}>
                      Make sure your server is active on this endpoint. Modifying this will automatically target WebSocket and Trigger REST APIs.
                    </span>
                  </div>

                  {/* Select: WS Handshake Modes */}
                  <div className="form-group" style={{ margin: 0 }}>
                    <label htmlFor="wsModeSelect">WebSocket Handshake Method</label>
                    <select
                      id="wsModeSelect"
                      className="select-field"
                      value={handshakeMode}
                      onChange={(e) => setHandshakeMode(e.target.value)}
                    >
                      <option value="both">Both (Handshake Query + Auth Payloads)</option>
                      <option value="query">Query Params Only (?userId=user_abc)</option>
                      <option value="auth">Auth Connection Payload Only</option>
                    </select>
                  </div>
                </div>

                {/* Bottom Settings controls */}
                <div style={{ display: 'flex', gap: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1.5rem' }}>
                  <button 
                    onClick={handleResetSettings} 
                    className="btn btn-danger" 
                    style={{ flexGrow: 1, padding: '0.85rem' }}
                  >
                    Reset Defaults
                  </button>
                  
                  {isConnected && (
                    <button 
                      onClick={() => {
                        handleDisconnect();
                        handleConnect();
                        toast.info('Reconnected with updated handshake configuration');
                      }} 
                      className="btn btn-primary"
                      style={{ flexGrow: 1, padding: '0.85rem' }}
                    >
                      Re-Establish Connection
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}
          </div>
        </div>
      </main>

      {/* Styled React Toast Container */}
      <ToastContainer />
    </div>
    </>
  );
}
