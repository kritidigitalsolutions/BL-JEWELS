import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './styles/globals.css';

if (import.meta.env.PROD && typeof window !== 'undefined' && window.console) {
  const noop = () => {};
  window.console.log = noop;
  window.console.info = noop;
  window.console.debug = noop;
  window.console.warn = noop;
  window.console.error = noop;
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
