import './App.css';
import './Doubt.css';
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home1 from './pages/Home1';
import EditorPage from './pages/EditorPage';
import { Toaster } from "react-hot-toast";

// The page background image is applied in index.css.
function App() {
  return (
    <div style={{ minHeight: "100vh" }}>
      <Toaster
        position='top-center'
        toastOptions={{
          success: {
            iconTheme: {
              primary: '#4aed88',
              secondary: '#1c1e29',
            },
          },
        }}
      />
      <BrowserRouter>
        <Routes>
          <Route path='/' element={<Home1 />} />
          <Route path='/editor/:id' element={<EditorPage />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;
