const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const { GoogleGenerativeAI } = require('@google/generative-ai');

class WorkitemAssistant {
  constructor(apiKey) {
    this.apiKey = apiKey || process.env.GEMINI_API_KEY;
    this.genAI = this.apiKey ? new GoogleGenerativeAI(this.apiKey) : null;
  }

  async processPrompt(prompt, workitemContext = {}) {
    try {
      if (!this.apiKey) {
        throw new Error('GEMINI_API_KEY is not configured. Please set the environment variable.');
      }

      const systemMessage = `You are a workitem assistant specialized in analyzing and summarizing work items. 
You have access to comprehensive workitem data including creator, subscribers, progress, activities, relationships, and all metadata.
Focus on generating detailed, structured summaries and analysis of workitem status and context.`;

      const contextualPrompt = this.buildContextualPrompt(prompt, workitemContext);
      const fullPrompt = `${systemMessage}\n\n${contextualPrompt}`;

      // Try direct API first, fallback to CLI
      try {
        return await this.callGeminiDirectAPI(fullPrompt);
      } catch (apiError) {
        console.log('Direct API failed, trying CLI fallback:', apiError.message);
        return await this.callGeminiCLI(fullPrompt);
      }
    } catch (error) {
      console.error('=== GEMINI ERROR ===');
      console.error('Error details:', error.message);
      
      return {
        success: false,
        error: `Gemini processing failed: ${error.message}`,
        response: null
      };
    }
  }

  async callGeminiDirectAPI(prompt) {
    if (!this.genAI) {
      throw new Error('Google Generative AI not initialized');
    }
    
    const model = this.genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();

    if (!text || text.trim().length === 0) {
      throw new Error('Gemini API returned empty response');
    }
    
    return {
      success: true,
      response: text.trim(),
      usage: null
    };
  }

  async callGeminiCLI(prompt) {
    // Escape quotes properly for shell command
    const escapedPrompt = prompt.replace(/"/g, '\\"').replace(/'/g, "\\'");
    const command = `echo '${escapedPrompt}' | npx gemini`;
    
    const { stdout, stderr } = await execAsync(command, {
      env: { ...process.env, GEMINI_API_KEY: this.apiKey },
      timeout: 30000, // 30 second timeout
      maxBuffer: 1024 * 1024 // 1MB buffer
    });

    if (stderr && !stdout) {
      throw new Error(`Gemini CLI error: ${stderr}`);
    }

    if (!stdout || stdout.trim().length === 0) {
      throw new Error('Gemini CLI returned empty response');
    }

    return {
      success: true,
      response: stdout.trim(),
      usage: null
    };
  }

  buildContextualPrompt(prompt, workitemContext) {
    let contextualPrompt = prompt;

    if (Object.keys(workitemContext).length > 0) {
      let contextInfo = 'Workitem Context Information:\n';
      
      // Core workitem information
      if (workitemContext.workitemNumber) contextInfo += `Workitem Number: ${workitemContext.workitemNumber}\n`;
      if (workitemContext.description) contextInfo += `Title/Description: ${workitemContext.description}\n`;
      if (workitemContext.status) contextInfo += `Status: ${workitemContext.status}\n`;
      if (workitemContext.priority) contextInfo += `Priority: ${workitemContext.priority}\n`;
      if (workitemContext.progress !== undefined) contextInfo += `Progress: ${workitemContext.progress}%\n`;
      
      // People involved
      if (workitemContext.createdBy) contextInfo += `Created By: ${workitemContext.createdBy}\n`;
      if (workitemContext.owner) contextInfo += `Current Owner: ${workitemContext.owner}\n`;
      
      // Timeline
      if (workitemContext.startDate) contextInfo += `Start Date: ${workitemContext.startDate}\n`;
      if (workitemContext.endDate) contextInfo += `End Date: ${workitemContext.endDate}\n`;
      
      // Activities and engagement
      if (workitemContext.activities && workitemContext.activities.length > 0) {
        const uniqueParticipants = [...new Set(workitemContext.activities.map(a => a.createdBy).filter(Boolean))];
        contextInfo += `Subscribers/Participants: ${uniqueParticipants.join(', ')}\n`;
        contextInfo += `Total Activities: ${workitemContext.activities.length}\n`;
        
        contextInfo += `\nRecent Activities:\n`;
        workitemContext.activities.slice(0, 5).forEach((activity, index) => {
          contextInfo += `${index + 1}. ${activity.createdBy || 'System'} (${activity.createdAt || 'Unknown date'}): ${activity.comment || activity.type || 'Activity'}\n`;
        });
      } else if (workitemContext.comments && workitemContext.comments.length > 0) {
        contextInfo += `Comments: ${workitemContext.comments.join('; ')}\n`;
      }
      
      // Categories and metadata
      if (workitemContext.linkedItems && workitemContext.linkedItems.length > 0) {
        contextInfo += `Categories/Tags: ${workitemContext.linkedItems.join(', ')}\n`;
      }
      if (workitemContext.quantification) contextInfo += `Quantification: ${workitemContext.quantification}\n`;

      contextualPrompt = `${contextInfo}\nUser Request: ${prompt}`;
    }

    return contextualPrompt;
  }

  async createProposal(workitemData, templateType = 'standard') {
    const proposalPrompt = `Create a business proposal document based on the provided workitem data. 
Use a ${templateType} template structure with the following sections:
- Executive Summary
- Project Overview
- Scope of Work
- Timeline
- Budget Considerations
- Next Steps

Format the output as a structured document that can be easily copied to Google Docs.`;

    return await this.processPrompt(proposalPrompt, workitemData);
  }

  async summarizeWorkitem(workitemData) {
    const summaryPrompt = `Provide a comprehensive workitem summary with the following sections:

## Workitem Overview
- Basic details and description
- Current status and progress

## People & Ownership
- Creator and current owner
- All subscribers/participants (from activities)

## Timeline & Progress
- Start and end dates
- Current progress percentage
- Key milestones from activities

## Activities Summary
- Recent activity overview
- Key decisions and updates
- Communication patterns

## Relationships
- Related/linked workitems
- Dependencies and blockers

## Key Insights
- Critical issues or risks
- Important decisions made
- Next steps or action items

Focus on extracting actionable insights and presenting a clear status picture.`;
    
    return await this.processPrompt(summaryPrompt, workitemData);
  }

}

module.exports = WorkitemAssistant;