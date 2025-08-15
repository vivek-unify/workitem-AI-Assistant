## Agent Development Memories

- Building intelligent agents to understand work items and leverage data from multiple sources (Google Drive, Google Docs)
- Developing a system to create business proposals using pre-defined templates
- Agents can:
  - Access work item data (descriptions, linked items, comments)
  - Generate documents automatically
  - Create Google Docs from templates
  - Allow user editing and collaborative suggestions
- Initial use case focuses on generating proposal documents that can be easily modified by users
- Key features include document generation, template-based creation, and collaborative editing capabilities
- Instead of Claude Code lets use Gemini CLI

## Implementation Notes

- Created WorkitemAssistant class using Gemini CLI
- Main function: `processPrompt(prompt, workitemContext)` - takes user input and workitem data
- Built-in helpers: `createProposal()` and `summarizeWorkitem()`
- Requires GEMINI_API_KEY environment variable
- Uses `npx gemini -p` command execution
- Run with: `node example-usage.js`

## UI Implementation

- React TypeScript frontend in `/frontend` directory
- Express API server in `api-server.js` 
- Main component: `WorkitemAssistant.tsx` with tabs for different actions
- Features: workitem data form, custom prompts, proposal generation, summaries
- Run full application: `npm run dev` (starts both API server and React app)
- Frontend runs on http://localhost:3000, API on http://localhost:3001