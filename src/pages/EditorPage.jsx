import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import axios from 'axios';
import { AiOutlineMenu } from 'react-icons/ai';
import ACTIONS from '../Action';
import { LANGUAGES, DEFAULT_LANGUAGE } from '../languages';
import { BACKEND_URL, disconnectSocket, initSocket } from '../Socket';
import Client from '../components/Client';
import Editor from '../components/Editor';
import Terminal from '../components/Terminal';
import DoubtSection from '../components/DoubtSection';
import bglogo from '../images/bglogo.png';

// Formats a /api/run response for the output panel.
export const formatRunResult = (result) => {
  const parts = [];
  if (result.compileOutput) parts.push(`Compiler output:\n${result.compileOutput}`);
  if (result.stdout) parts.push(result.stdout);
  if (result.stderr) parts.push(`stderr:\n${result.stderr}`);
  if (result.message) parts.push(result.message);
  if (!parts.length) parts.push('(no output)');
  const meta = [result.status, result.time && `${result.time}s`, result.memory && `${result.memory} KB`]
    .filter(Boolean)
    .join(' | ');
  return `${parts.join('\n')}\n\n[${meta}]`;
};

function EditorPage() {
  const socketRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { id: roomId } = useParams();
  const username = location.state?.username;

  const [isChatShown, setChatShown] = useState(false);
  const [menuOpen, setMenuOpen] = useState(true);
  const [doubt, setDoubt] = useState('');
  const [allDoubts, setAllDoubts] = useState({});
  const [code, setCode] = useState('');
  const [clients, setClients] = useState([]);
  const [hostId, setHostId] = useState(null);
  const [mySocketId, setMySocketId] = useState(null);
  const [locked, setLocked] = useState(false);
  const [language, setLanguage] = useState(DEFAULT_LANGUAGE);
  const [output, setOutput] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [input, setInput] = useState('');

  const isHost = Boolean(mySocketId) && mySocketId === hostId;
  const readOnly = locked && !isHost;

  useEffect(() => {
    if (!username) return undefined;
    let cancelled = false;

    const applyRoomState = (state) => {
      if (!state) return;
      setCode(state.code || '');
      setLanguage(state.language || DEFAULT_LANGUAGE);
      setLocked(Boolean(state.locked));
      setHostId(state.hostId);
      setAllDoubts(state.doubts || {});
    };

    const join = (socket) => {
      socket.emit(ACTIONS.JOIN, { roomId, username }, (res) => {
        if (res?.error) {
          toast.error(res.error);
          navigate('/');
          return;
        }
        setMySocketId(socket.id);
        setClients(res.clients);
        applyRoomState(res.roomState);
      });
    };

    const init = async () => {
      let socket;
      try {
        socket = await initSocket();
      } catch (err) {
        toast.error('Could not connect to the collaboration server');
        navigate('/');
        return;
      }
      if (cancelled) {
        disconnectSocket(socket);
        return;
      }
      socketRef.current = socket;

      socket.on(ACTIONS.JOINED, ({ clients: list, username: joinedName, socketId, hostId: host }) => {
        setClients(list);
        setHostId(host);
        if (socketId !== socket.id) toast.success(`${joinedName} joined the room`);
      });
      socket.on(ACTIONS.DISCONNECTED, ({ username: leftName, clients: list, hostId: host, locked: isLocked }) => {
        setClients(list);
        setHostId(host);
        setLocked(isLocked);
        toast(`${leftName} left the room`);
      });
      socket.on(ACTIONS.SYNC_CODE, ({ code: remoteCode }) => setCode(remoteCode ?? ''));
      socket.on(ACTIONS.LOCK_ACCESS, ({ locked: isLocked }) => {
        setLocked(isLocked);
        toast.success(`Editor ${isLocked ? 'locked by the host' : 'unlocked'}`);
      });
      socket.on(ACTIONS.LANGUAGE_CHANGE, ({ language: lang, username: by }) => {
        setLanguage(lang);
        toast(`${by} switched to ${LANGUAGES[lang]?.label || lang}`);
      });
      socket.on(ACTIONS.DOUBT, ({ doubts, username: askedBy }) => {
        setAllDoubts(doubts);
        toast.success(`${askedBy} asked a doubt!`);
      });
      // Rejoin automatically after a dropped connection.
      socket.io.on('reconnect', () => join(socket));

      join(socket);
    };

    init();

    return () => {
      cancelled = true;
      if (socketRef.current) {
        socketRef.current.io.off('reconnect');
        disconnectSocket(socketRef.current);
        socketRef.current = null;
      }
    };
  }, [roomId, username, navigate]);

  const handleCodeChange = useCallback((value) => {
    setCode(value);
    socketRef.current?.emit(ACTIONS.CODE_CHANGE, { roomId, code: value });
  }, [roomId]);

  if (!username) {
    return <Navigate to="/" />;
  }

  const copyRoomId = async () => {
    try {
      await navigator.clipboard.writeText(roomId);
      toast.success('Room ID copied!');
    } catch (err) {
      toast.error('Failed to copy room ID');
    }
  };

  const askDoubt = (e) => {
    e.preventDefault();
    if (!doubt.trim()) {
      toast.error('Doubt cannot be empty');
      return;
    }
    socketRef.current?.emit(ACTIONS.DOUBT, { roomId, doubt });
    setDoubt('');
  };

  const toggleLock = () => {
    socketRef.current?.emit(ACTIONS.LOCK_ACCESS, { roomId, locked: !locked });
  };

  const changeLanguage = (e) => {
    const lang = e.target.value;
    setLanguage(lang);
    socketRef.current?.emit(ACTIONS.LANGUAGE_CHANGE, { roomId, language: lang });
  };

  const leaveRoom = () => {
    socketRef.current?.emit(ACTIONS.LEAVE);
    navigate('/');
    toast.success('You left the room');
  };

  const downloadFile = () => {
    if (!code) {
      toast.error('No code to download');
      return;
    }
    const ext = LANGUAGES[language]?.extension || 'txt';
    const element = document.createElement('a');
    element.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
    element.download = `code.${ext}`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    URL.revokeObjectURL(element.href);
  };

  const runCode = async () => {
    setEditorOpen(true);
    if (!code.trim()) {
      setOutput('Please write some code first');
      return;
    }
    setIsRunning(true);
    try {
      const { data } = await axios.post(`${BACKEND_URL}/api/run`, { language, code, stdin: input });
      setOutput(formatRunResult(data));
    } catch (error) {
      setOutput(`Error: ${error.response?.data?.error || error.message}`);
    } finally {
      setIsRunning(false);
    }
  };

  const host = clients.find((c) => c.isHost);
  const contributors = clients.filter((c) => !c.isHost);

  return (
    <div className="mainWrap" style={{ gridTemplateColumns: `${menuOpen ? '230px' : '0'} 1fr${editorOpen ? ' 0.4fr' : ''}` }}>
      <div className="aside" style={{ position: 'relative' }}>
        <div className="menu-options" style={{ left: menuOpen ? '230px' : '0px' }} onClick={() => setMenuOpen(!menuOpen)}>
          <AiOutlineMenu />
        </div>
        <div className="asideInner">
          <div className="logo">
            <h2 className="logo_design">
              <img src={bglogo} alt="CodeTogether" style={{ width: '220px' }} />
            </h2>
          </div>
          <h3>Host</h3>
          <div className="clientsList">
            {host && <Client username={host.username} isSelf={host.socketId === mySocketId} />}
          </div>
          <h3>Contributors</h3>
          <div className="clientsList">
            {contributors.map((item) => (
              <Client key={item.socketId} username={item.username} isSelf={item.socketId === mySocketId} />
            ))}
          </div>
        </div>
        <select
          className="btn copyBtn"
          value={language}
          onChange={changeLanguage}
          disabled={readOnly}
          style={{ marginBottom: '10px', outline: 'none' }}
        >
          {Object.entries(LANGUAGES).map(([key, lang]) => (
            <option key={key} value={key}>{lang.label}</option>
          ))}
        </select>
        <button className="btn copyBtn" onClick={copyRoomId}>
          Copy ROOM ID
        </button>
        <button className="btn leaveBtn" onClick={leaveRoom}>
          Leave
        </button>
      </div>

      <div className="editorWrap">
        {readOnly && <div className="lockBanner">The host has locked the editor. You can read and run the code.</div>}
        <Editor code={code} onChange={handleCodeChange} readOnly={readOnly} language={language} />
      </div>

      {editorOpen && (
        <div className="terminal">
          <Terminal
            output={output}
            isRunning={isRunning}
            setEditorOpen={setEditorOpen}
            setInput={setInput}
            input={input}
            runCode={runCode}
          />
        </div>
      )}

      <div className="editorActions">
        <button className="btn doubtBtn" onClick={runCode} disabled={isRunning}>
          {isRunning ? 'Running...' : 'Run Code'}
        </button>
        {isHost && (
          <button className="btn doubtBtn" onClick={toggleLock}>
            {locked ? 'Unlock' : 'Lock'} Editor
          </button>
        )}
        <button className="btn doubtBtn" onClick={downloadFile}>
          Download Code
        </button>
        <button className="btn doubtBtn" onClick={() => setChatShown(true)}>
          Ask a doubt?
        </button>
      </div>

      {isChatShown && (
        <DoubtSection
          status={setChatShown}
          setDoubt={setDoubt}
          doubt={doubt}
          askDoubt={askDoubt}
          allDoubts={allDoubts}
        />
      )}
    </div>
  );
}

export default EditorPage;
