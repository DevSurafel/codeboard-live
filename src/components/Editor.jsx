import React, { useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { material } from '@uiw/codemirror-theme-material';
import { javascript } from '@codemirror/lang-javascript';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { java } from '@codemirror/lang-java';
import { EditorView } from '@codemirror/view';

const languageExtension = {
  cpp: () => cpp(),
  c: () => cpp(),
  javascript: () => javascript({ jsx: true }),
  python: () => python(),
  java: () => java(),
};

// Controlled editor. Remote updates arrive through the `code` prop; the
// underlying component tags those as external, so onChange only fires for
// local typing and remote code is never echoed back to the room.
function Editor({ code, onChange, readOnly, language }) {
  const extensions = useMemo(
    () => [(languageExtension[language] || languageExtension.javascript)(), EditorView.lineWrapping],
    [language]
  );

  return (
    <div className="editor-container">
      <CodeMirror
        value={code}
        height="100%"
        width="100%"
        theme={material}
        extensions={extensions}
        basicSetup={{
          lineNumbers: true,
          foldGutter: true,
          highlightActiveLine: true,
          bracketMatching: true,
          autocompletion: true,
          closeBrackets: true,
        }}
        onChange={onChange}
        editable={!readOnly}
        readOnly={readOnly}
      />
    </div>
  );
}

export default Editor;
