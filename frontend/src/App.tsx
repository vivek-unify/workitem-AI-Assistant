import React from 'react';
import './App.css';
import WorkitemAssistant from './components/WorkitemAssistant';

function App() {
  return (
    <div className="App">
      <header className="App-header">
        <h1>Business Flow - Workitem Assistant</h1>
        <p>AI-powered business proposal generation</p>
      </header>
      <main>
        <WorkitemAssistant />
      </main>
    </div>
  );
}

export default App;
