# Workitem AI Assistant 🤖

An intelligent workitem analysis assistant that uses AI to provide comprehensive insights, analysis, and recommendations for workitem management.

## ✨ Features

### 🧠 Intelligent Analysis
- **Smart Data Processing**: AI analyzes ALL workitem data including status, timeline, people, activities, and attachments
- **Business Intelligence**: Provides actionable insights, identifies risks, and suggests next steps
- **Pattern Recognition**: Detects activity patterns, timeline issues, and participation analysis

### 💬 Modern Chat Interface
- **Beautiful UI**: Modern chat interface with gradient backgrounds and smooth animations
- **Quick Replies**: Pre-built questions for common workitem analysis needs
- **Real-time Feedback**: Typing indicators, loading states, and responsive design
- **Context Awareness**: Shows workitem context and available data points

### 📊 Comprehensive Workitem Analysis
- **Complete Data Access**: Processes all workitem fields including activities, attachments, people, timeline
- **Timeline Intelligence**: Calculates urgency, identifies overdue items, analyzes duration
- **Team Analysis**: Identifies key participants, activity patterns, and engagement levels
- **Document Intelligence**: Analyzes attached documents (PDF, Word, Excel) for key insights
- **Risk Assessment**: Proactive identification of potential issues and blockers

### 🔧 Additional Features
- **Template-based Proposal Generation**: Create business proposals using customizable templates
- **Document Processing**: Upload and analyze attachments with AI-powered content extraction
- **Multi-format Support**: Works with workitem data from various sources
- **Live Data Integration**: Connects to workitem APIs for real-time data analysis

## 🚀 Getting Started

### Prerequisites
- Node.js 16+ 
- npm or yarn
- Gemini API Key (for AI functionality)

### Installation

1. **Clone the repository**
   ```bash
   git clone git@github.com:vivek-unify/workitem-AI-Assistant.git
   cd workitem-AI-Assistant
   ```

2. **Install dependencies**
   ```bash
   npm install
   cd frontend && npm install && cd ..
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Edit .env and add your GEMINI_API_KEY
   ```

4. **Start the application**
   ```bash
   npm run dev
   ```

   This will start:
   - API server on http://localhost:3001
   - React frontend on http://localhost:3002

## 🎯 Usage

### Basic Workitem Analysis

1. **Load Workitem Data**
   - Enter workitem number and auth token
   - Click "Fetch Workitem Details"

2. **Use the AI Assistant**
   - Switch to the "Ask Bot" tab
   - Use quick reply buttons or ask custom questions
   - Get intelligent insights and recommendations

### Example Questions for the Bot

- "What's the current status and should I be concerned about anything?"
- "Who are the key people involved and what are they doing?"
- "What are the recent activities and any important updates?"
- "Analyze the attached documents and tell me key insights"
- "What are the next steps and recommendations?"

### Advanced Features

- **Business Proposal Generation**: Use the "Business Proposal" tab to create professional proposals
- **Template Management**: Upload custom templates in the "Templates" tab
- **Document Analysis**: The bot automatically processes attachments for deeper insights

## 🏗️ Architecture

```
├── api-server.js              # Express API server
├── workitem-assistant.js     # AI assistant with Gemini integration
├── attachment-processor.js   # Document processing utilities
├── frontend/                 # React TypeScript frontend
│   ├── src/components/
│   │   ├── WorkitemAssistant.tsx  # Main component
│   │   └── WorkitemAssistant.css  # Modern chat UI styles
│   └── ...
├── sample-template.txt       # Default proposal template
└── README.md
```

## 🤖 AI Capabilities

The AI assistant uses Google's Gemini model to provide:

- **Contextual Understanding**: Analyzes the full workitem context
- **Pattern Recognition**: Identifies trends and anomalies in workitem data
- **Risk Assessment**: Proactive identification of potential issues
- **Business Insights**: Actionable recommendations based on workitem status
- **Document Analysis**: Extracts and analyzes content from attachments

## 🎨 UI Features

- **Modern Chat Interface**: Inspired by best-in-class chat applications
- **Responsive Design**: Works on desktop and mobile devices
- **Smooth Animations**: Professional animations and transitions
- **Context Awareness**: Dynamic UI that adapts based on available data
- **Accessibility**: Keyboard navigation and screen reader support

## 🔧 Configuration

### Environment Variables

```bash
GEMINI_API_KEY=your_gemini_api_key_here
PORT=3001
```

### API Endpoints

- `POST /api/workitem-bot` - AI assistant chat endpoint
- `POST /api/fetch-workitem` - Fetch workitem details
- `POST /api/create-proposal` - Generate business proposals
- `POST /api/process-attachments` - Process document attachments

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Make your changes and commit: `git commit -m 'Add feature'`
4. Push to the branch: `git push origin feature-name`
5. Submit a pull request

## 📄 License

This project is licensed under the ISC License.

## 🚀 Deployment

The application can be deployed to any Node.js hosting service:

1. **Build the frontend**
   ```bash
   cd frontend && npm run build
   ```

2. **Deploy both backend and frontend**
   - Backend: Deploy `api-server.js` and related files
   - Frontend: Deploy the built React app from `frontend/build/`

## 📞 Support

For questions, issues, or feature requests, please open an issue on GitHub.

---

**Built with ❤️ using React, TypeScript, Node.js, Express, and Google Gemini AI**