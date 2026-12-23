import React from 'react';

function Terminal({ output, isRunning, setEditorOpen, setInput, input, runCode }) {
  // Ctrl/Cmd + Enter inside the input box runs the code again.
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      runCode();
    }
  };

  return (
    <div>
      <button className="terminalCross" onClick={() => setEditorOpen(false)} aria-label="Close terminal">
        x
      </button>
      <h3>Input (stdin)</h3>
      <textarea
        className="terminalOutput"
        cols="30"
        rows="6"
        value={input}
        placeholder="Program input. Ctrl+Enter to run"
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
      ></textarea>
      <hr />
      <h3>Output</h3>
      <textarea value={isRunning ? 'Running...' : output} readOnly className="terminalOutput"></textarea>
    </div>
  );
}

export default Terminal;
