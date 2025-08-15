// Load environment variables FIRST - before any other requires
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');
const multer = require('multer');
const WorkitemAssistant = require('./workitem-assistant');
const AttachmentProcessor = require('./attachment-processor');

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

const assistant = new WorkitemAssistant();
const attachmentProcessor = new AttachmentProcessor();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/')
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname)
  }
});

// Configure multer for attachment uploads
const attachmentStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'temp_attachments/')
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname)
  }
});

const upload = multer({ storage: storage });
const uploadAttachments = multer({ 
  storage: attachmentStorage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
    files: 20 // Maximum 20 files
  }
});

// Ensure temp_attachments directory exists
if (!require('fs').existsSync('temp_attachments/')) {
  require('fs').mkdirSync('temp_attachments/', { recursive: true });
}

console.log('=== API Keys Loaded ===');
console.log('Gemini API:', process.env.GEMINI_API_KEY ? '✓ Configured' : '✗ Missing');

// Test endpoint for bot functionality
app.post('/api/test-bot', async (req, res) => {
  try {
    console.log('=== BOT TEST ENDPOINT ===');
    const result = await assistant.processPrompt('Hello, can you tell me you are working correctly?', {});
    console.log('Test result:', result);
    res.json(result);
  } catch (error) {
    console.error('Test error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});


app.post('/api/process-prompt', async (req, res) => {
  try {
    const { prompt, workitemContext } = req.body;
    
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    const result = await assistant.processPrompt(prompt, workitemContext || {});
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});


app.post('/api/summarize-workitem', async (req, res) => {
  try {
    const { workitemData } = req.body;
    
    if (!workitemData) {
      return res.status(400).json({ error: 'Workitem data is required' });
    }

    const result = await assistant.summarizeWorkitem(workitemData);
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});


app.post('/api/fetch-workitem', async (req, res) => {
  try {
    const { workitemNumber, authToken } = req.body;
    
    if (!workitemNumber || !authToken) {
      return res.status(400).json({ 
        success: false, 
        error: 'Workitem number and auth token are required' 
      });
    }

    const apiUrl = `https://dev.rufous.com/api/workItem/sudo/details/${workitemNumber}`;
    
    console.log(`Calling API: ${apiUrl}`);
    console.log(`authtoken: ${authToken.substring(0, 20)}...`);
    
    let response;
    try {
      response = await axios.get(apiUrl, {
        headers: {
          'authtoken': authToken,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });
      console.log('HTTP request completed successfully');
      console.log(`API Response Status: ${response.status}`);
      console.log(`API Response Data Length: ${JSON.stringify(response.data).length}`);
      
      // Log first part of response to see structure
      const responseStr = JSON.stringify(response.data);
      if (responseStr.length > 0) {
        console.log(`First 200 chars: ${responseStr.substring(0, 200)}`);
      }
    } catch (httpError) {
      console.error('HTTP request error:', httpError.message);
      console.error('Response status:', httpError.response?.status);
      console.error('Response data:', httpError.response?.data);
      
      return res.status(httpError.response?.status || 500).json({
        success: false,
        error: `API request failed: ${httpError.message}`
      });
    }

    // Axios automatically parses JSON, so response.data is already an object
    const apiData = response.data;
    console.log('API Data received successfully');
    console.log('Has workItemInfo:', !!apiData.workItemInfo);
    console.log('Has activitesData:', !!apiData.activitesData);
    
    // Log the complete raw API response (disabled for performance)
    // console.log('\n=== COMPLETE RAW API RESPONSE ===');
    // console.log(JSON.stringify(apiData, null, 2));
    // console.log('=== END RAW API RESPONSE ===\n');
    
    // Debug: Log the structure to find linked workitems
    const workItem = apiData.workItemInfo || {};
    console.log('\n=== DEBUG: Workitem Structure ===');
    console.log('Keys in workItem:', Object.keys(workItem));
    
    // Check for any fields that might contain linked workitems
    Object.keys(workItem).forEach(key => {
      const value = workItem[key];
      if (Array.isArray(value) && value.length > 0) {
        console.log(`Field "${key}":`, value.slice(0, 2)); // Show first 2 items
      } else if (typeof value === 'object' && value !== null) {
        console.log(`Field "${key}" (object):`, Object.keys(value));
      }
    });
    console.log('=== END DEBUG ===\n');
    
    // Transform API response to our workitem format
    let workitemData;
    try {
      const workItem = apiData.workItemInfo || {};
      const activities = apiData.activitesData || [];
      
      // Debug additionalFields and activities before extraction
      console.log('\n=== ADDITIONAL FIELDS DEBUG ===');
      console.log('additionalFields exists:', !!workItem.additionalFields);
      if (workItem.additionalFields) {
        console.log('additionalFields keys:', Object.keys(workItem.additionalFields));
        console.log('linkedWorkitems value:', workItem.additionalFields.linkedWorkitems);
        console.log('linkedWorkitems type:', typeof workItem.additionalFields.linkedWorkitems);
        console.log('Full additionalFields:', JSON.stringify(workItem.additionalFields, null, 2));
      }
      console.log('\n=== ACTIVITIES DEBUG ===');
      console.log('Activities count:', activities.length);
      if (activities.length > 0) {
        console.log('Sample activities (first 3):');
        activities.slice(0, 3).forEach((activity, i) => {
          console.log(`Activity ${i + 1}:`, {
            comment: activity.comment,
            type: activity.type,
            createdBy: activity.createdBy?.userFirstName,
            createdAt: activity.createdAt
          });
        });
      }
      console.log('=== END DEBUG ===\n');
      
      // Enhanced activity processing for comprehensive analysis
      const processedActivities = activities.map(activity => ({
        id: activity.id,
        type: activity.type || 'comment',
        comment: activity.comment || '',
        createdBy: activity.createdBy ? `${activity.createdBy.userFirstName} ${activity.createdBy.userLastName}` : 'System',
        createdAt: activity.createdAt ? new Date(activity.createdAt).toLocaleDateString() : '',
        rawCreatedAt: activity.createdAt
      })).filter(activity => activity.comment || activity.type !== 'comment'); // Filter out empty comments but keep other activity types
      
      // Extract unique participants/subscribers from activities
      const participants = [...new Set(processedActivities.map(a => a.createdBy).filter(name => name !== 'System'))];
      
      // Extract meaningful data from the complex API response
      workitemData = {
        description: workItem.title || workItem.description || 'No description available',
        linkedItems: [
          workItem.teamsId?.name || 'Engineering Team',
          workItem.categoriesId?.name?.name || 'Berlin Ltd',
          workItem.typeId?.name || 'Leave Form'
        ].filter(Boolean),
        comments: activities
          .filter(activity => activity && activity.comment && !activity.comment.includes('updated') && !activity.comment.includes('changed'))
          .map(activity => `${activity.createdBy?.userFirstName || 'User'}: ${activity.comment}`)
          .slice(0, 5), // Limit to 5 most relevant comments
        status: workItem.statusId?.data?.label || 'Unknown',
        priority: workItem.priority || workItem.additionalFields?.priority || 'Medium',
        // Enhanced people and ownership tracking
        owner: workItem.owner ? `${workItem.owner.userFirstName} ${workItem.owner.userLastName}` : 'Unassigned',
        workitemNumber: workItem.workitemInvoiceId || workitemNumber,
        startDate: workItem.startDate ? new Date(workItem.startDate).toLocaleDateString() : '',
        endDate: workItem.endDate ? new Date(workItem.endDate).toLocaleDateString() : '',
        progress: workItem.progress || 0,
        quantification: workItem.quantification || '',
        createdBy: workItem.createdBy ? `${workItem.createdBy.userFirstName} ${workItem.createdBy.userLastName}` : 'Unknown',
        createdAt: workItem.createdAt ? new Date(workItem.createdAt).toLocaleDateString() : '',
        // Enhanced activity and participant tracking
        activities: processedActivities,
        participants: participants,
        totalActivities: activities.length,
        // Extract attachments if available
        attachments: workItem.attachments || [],
        // Extract linked workitems (legacy method, will be replaced by API call)
        linkedWorkitems: [],
        // Store the workitem ID for fetching related workitems
        workitemId: workItem.id,
        // Additional metadata
        category: workItem.categoriesId?.name?.name || '',
        team: workItem.teamsId?.name || '',
        type: workItem.typeId?.name || ''
      };
    } catch (dataError) {
      console.error('Error extracting workitem data:', dataError);
      console.error('Stack trace:', dataError.stack);
      return res.status(500).json({
        success: false,
        error: 'Error processing workitem data: ' + dataError.message
      });
    }

    console.log('Workitem data processed successfully');
    console.log('Final workitem data:', JSON.stringify(workitemData, null, 2));

    res.json({
      success: true,
      workitemData,
      rawData: apiData // Include raw data for debugging
    });

  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});






// Template upload endpoint
app.post('/api/upload-template', upload.single('template'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No template file uploaded' });
    }

    res.json({
      success: true,
      templatePath: req.file.path,
      templateName: req.file.originalname,
      message: 'Template uploaded successfully'
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Create proposal with template endpoint
app.post('/api/create-proposal-with-template', async (req, res) => {
  try {
    const { workitemData, templatePath, createGoogleDoc, templateType } = req.body;
    
    if (!workitemData) {
      return res.status(400).json({ error: 'Workitem data is required' });
    }

    let templateContent = '';
    
    // Use uploaded template or default sample template
    if (templatePath && templatePath !== '') {
      try {
        // Check file extension to determine how to process
        const fileExtension = templatePath.toLowerCase().split('.').pop();
        
        if (fileExtension === 'docx') {
          // For .docx files, we'll use the default template since we can't easily extract text
          console.log('DOCX files not supported for text extraction, using default template');
          templateContent = await fs.readFile('./sample-template.txt', 'utf8');
        } else {
          // For .txt and .md files, read as text
          templateContent = await fs.readFile(templatePath, 'utf8');
        }
      } catch (error) {
        console.log('Custom template not found, using default template');
        templateContent = await fs.readFile('./sample-template.txt', 'utf8');
      }
    } else {
      templateContent = await fs.readFile('./sample-template.txt', 'utf8');
    }

    // Replace template variables with workitem data
    const currentDate = new Date().toLocaleDateString();
    const processedTemplate = templateContent
      .replace(/{{TITLE}}/g, workitemData.description || 'Untitled Project')
      .replace(/{{WORKITEM_NUMBER}}/g, workitemData.workitemNumber || 'N/A')
      .replace(/{{DATE}}/g, currentDate)
      .replace(/{{OWNER}}/g, workitemData.owner || 'Unassigned')
      .replace(/{{STATUS}}/g, workitemData.status || 'Unknown')
      .replace(/{{PRIORITY}}/g, workitemData.priority || 'Medium')
      .replace(/{{PROGRESS}}/g, (workitemData.progress || 0).toString())
      .replace(/{{START_DATE}}/g, workitemData.startDate || 'TBD')
      .replace(/{{END_DATE}}/g, workitemData.endDate || 'TBD')
      .replace(/{{QUANTIFICATION}}/g, workitemData.quantification || 'TBD')
      .replace(/{{CREATED_BY}}/g, workitemData.createdBy || 'Unknown')
      .replace(/{{LINKED_ITEMS}}/g, workitemData.linkedItems ? workitemData.linkedItems.map(item => `- ${item}`).join('\n') : '- No linked items')
      .replace(/{{COMMENTS}}/g, workitemData.comments ? workitemData.comments.join('\n- ') : 'No comments available');

    // Generate AI analysis using the assistant
    const aiAnalysisPrompt = `Based on the workitem data provided, generate a detailed business analysis covering potential challenges, opportunities, technical requirements, and strategic recommendations for this project.`;
    const aiResult = await assistant.processPrompt(aiAnalysisPrompt, workitemData);
    
    const aiAnalysis = aiResult.success ? aiResult.response : 'AI analysis unavailable';
    const finalTemplate = processedTemplate.replace(/{{AI_ANALYSIS}}/g, aiAnalysis);

    res.json({
      success: true,
      response: finalTemplate,
      templateUsed: templatePath || 'default',
      message: 'Business proposal generated successfully'
    });

  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Create basic proposal endpoint (without template)
app.post('/api/create-proposal', async (req, res) => {
  try {
    const { workitemData, templateType } = req.body;
    
    if (!workitemData) {
      return res.status(400).json({ error: 'Workitem data is required' });
    }

    const result = await assistant.createProposal(workitemData, templateType || 'standard');
    res.json(result);
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Get available templates endpoint
app.get('/api/templates', async (req, res) => {
  try {
    const templates = [];
    
    // Add default template
    templates.push({
      name: 'Default Business Proposal',
      path: './sample-template.txt',
      isDefault: true
    });
    
    // Check for uploaded templates
    try {
      const files = await fs.readdir('./uploads');
      const templateFiles = files.filter(file => 
        file.endsWith('.txt') || file.endsWith('.md')
      );
      
      for (const file of templateFiles) {
        templates.push({
          name: file,
          path: `./uploads/${file}`,
          isDefault: false,
          uploadDate: (await fs.stat(`./uploads/${file}`)).mtime
        });
      }
    } catch (error) {
      console.log('No uploads directory or files found');
    }

    res.json({
      success: true,
      templates
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Process workitem attachments endpoint
app.post('/api/process-attachments', async (req, res) => {
  try {
    const { workitemId, authToken, options = {} } = req.body;
    
    if (!workitemId || !authToken) {
      return res.status(400).json({ 
        success: false, 
        error: 'Workitem ID and auth token are required' 
      });
    }

    console.log(`Processing attachments for workitem: ${workitemId}`);
    
    // Fetch attachments from the workitem API
    const apiUrl = `https://dev.rufous.com/api/workItem/sudo/attachments/${workitemId}`;
    
    let attachmentsResponse;
    try {
      attachmentsResponse = await axios.get(apiUrl, {
        headers: {
          'authtoken': authToken,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });
    } catch (error) {
      console.error('Error fetching attachments from API:', error.message);
      return res.status(error.response?.status || 500).json({
        success: false,
        error: `Failed to fetch attachments: ${error.message}`
      });
    }

    const attachments = attachmentsResponse.data?.attachments || [];
    
    if (attachments.length === 0) {
      return res.json({
        success: true,
        message: 'No attachments found for this workitem',
        processedAttachments: null,
        attachmentContent: ''
      });
    }

    // Process attachments with the attachment processor
    const processingOptions = {
      maxConcurrent: options.maxConcurrent || 3,
      maxContentLength: options.maxContentLength || 15000,
      includeImages: options.includeImages || false
    };

    const processedAttachments = await attachmentProcessor.processAttachments(attachments, processingOptions);
    
    // Generate attachment summary for AI processing
    const attachmentContent = attachmentProcessor.generateAttachmentSummary(processedAttachments);

    res.json({
      success: true,
      processedAttachments: processedAttachments,
      attachmentContent: attachmentContent,
      attachmentCount: attachments.length,
      processedCount: processedAttachments.processedCount
    });

  } catch (error) {
    console.error('Error processing attachments:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Enhanced proposal generation with attachment content
app.post('/api/create-proposal-with-attachments', async (req, res) => {
  try {
    const { 
      workitemData, 
      templatePath, 
      createGoogleDoc, 
      templateType,
      includeAttachments = false,
      attachmentOptions = {},
      authToken 
    } = req.body;
    
    if (!workitemData) {
      return res.status(400).json({ error: 'Workitem data is required' });
    }

    let templateContent = '';
    let attachmentContent = '';
    
    // Process template
    if (templatePath && templatePath !== '') {
      try {
        const fileExtension = templatePath.toLowerCase().split('.').pop();
        
        if (fileExtension === 'docx') {
          console.log('DOCX files not supported for text extraction, using default template');
          templateContent = await fs.readFile('./sample-template.txt', 'utf8');
        } else {
          templateContent = await fs.readFile(templatePath, 'utf8');
        }
      } catch (error) {
        console.log('Custom template not found, using default template');
        templateContent = await fs.readFile('./sample-template.txt', 'utf8');
      }
    } else {
      templateContent = await fs.readFile('./sample-template.txt', 'utf8');
    }

    // Process attachments if requested and workitem ID is available
    if (includeAttachments && workitemData.workitemId && authToken) {
      try {
        console.log('Processing attachments for proposal generation...');
        
        const attachmentProcessingOptions = {
          maxConcurrent: attachmentOptions.maxConcurrent || 3,
          maxContentLength: attachmentOptions.maxContentLength || 10000,
          includeImages: attachmentOptions.includeImages || false
        };

        // Fetch attachments from API
        const apiUrl = `https://dev.rufous.com/api/workItem/sudo/attachments/${workitemData.workitemId}`;
        
        const attachmentsResponse = await axios.get(apiUrl, {
          headers: {
            'authtoken': authToken,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          }
        });

        const attachments = attachmentsResponse.data?.attachments || [];
        
        if (attachments.length > 0) {
          const processedAttachments = await attachmentProcessor.processAttachments(attachments, attachmentProcessingOptions);
          attachmentContent = attachmentProcessor.generateAttachmentSummary(processedAttachments);
        }
      } catch (error) {
        console.error('Error processing attachments for proposal:', error);
        attachmentContent = '\n=== ATTACHMENT PROCESSING ERROR ===\n' + 
                           `Failed to process attachments: ${error.message}\n`;
      }
    }

    // Replace template variables with workitem data
    const currentDate = new Date().toLocaleDateString();
    let processedTemplate = templateContent
      .replace(/{{TITLE}}/g, workitemData.description || 'Untitled Project')
      .replace(/{{WORKITEM_NUMBER}}/g, workitemData.workitemNumber || 'N/A')
      .replace(/{{DATE}}/g, currentDate)
      .replace(/{{OWNER}}/g, workitemData.owner || 'Unassigned')
      .replace(/{{STATUS}}/g, workitemData.status || 'Unknown')
      .replace(/{{PRIORITY}}/g, workitemData.priority || 'Medium')
      .replace(/{{PROGRESS}}/g, (workitemData.progress || 0).toString())
      .replace(/{{START_DATE}}/g, workitemData.startDate || 'TBD')
      .replace(/{{END_DATE}}/g, workitemData.endDate || 'TBD')
      .replace(/{{QUANTIFICATION}}/g, workitemData.quantification || 'TBD')
      .replace(/{{CREATED_BY}}/g, workitemData.createdBy || 'Unknown')
      .replace(/{{LINKED_ITEMS}}/g, workitemData.linkedItems ? workitemData.linkedItems.map(item => `- ${item}`).join('\n') : '- No linked items')
      .replace(/{{COMMENTS}}/g, workitemData.comments ? workitemData.comments.join('\n- ') : 'No comments available');

    // Generate AI analysis with attachment content if available
    let aiAnalysisPrompt = `Based on the workitem data provided, generate a detailed business analysis covering potential challenges, opportunities, technical requirements, and strategic recommendations for this project.`;
    
    if (attachmentContent && attachmentContent.trim()) {
      aiAnalysisPrompt += `\n\nAdditionally, please analyze the following attached documents and incorporate relevant information from them:\n${attachmentContent}`;
    }
    
    const aiResult = await assistant.processPrompt(aiAnalysisPrompt, workitemData);
    const aiAnalysis = aiResult.success ? aiResult.response : 'AI analysis unavailable';
    
    // Add attachment content section if available
    let attachmentSection = '';
    if (attachmentContent && attachmentContent.trim()) {
      attachmentSection = `\n\n## Attachment Analysis\n\n${attachmentContent}`;
    }
    
    const finalTemplate = processedTemplate
      .replace(/{{AI_ANALYSIS}}/g, aiAnalysis)
      .replace(/{{ATTACHMENT_CONTENT}}/g, attachmentSection);

    res.json({
      success: true,
      response: finalTemplate,
      templateUsed: templatePath || 'default',
      attachmentsProcessed: includeAttachments,
      message: 'Business proposal with attachments generated successfully'
    });

  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Process uploaded attachments endpoint
app.post('/api/process-uploaded-attachments', uploadAttachments.array('attachments', 20), async (req, res) => {
  try {
    const files = req.files;
    const options = JSON.parse(req.body.options || '{}');

    if (!files || files.length === 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'No files uploaded' 
      });
    }

    console.log(`Processing ${files.length} uploaded attachments...`);

    // Convert uploaded files to attachment format
    const attachments = files.map(file => ({
      id: file.filename,
      name: file.originalname,
      url: null, // Local file, no URL needed
      localPath: file.path
    }));

    // Process attachments with the attachment processor
    const processingOptions = {
      maxConcurrent: options.maxConcurrent || 3,
      maxContentLength: options.maxContentLength || 15000,
      includeImages: options.includeImages || false
    };

    const processedAttachments = await attachmentProcessor.processUploadedAttachments(attachments, processingOptions);
    
    // Generate attachment summary for AI processing
    const attachmentContent = attachmentProcessor.generateAttachmentSummary(processedAttachments);

    res.json({
      success: true,
      processedAttachments: processedAttachments,
      attachmentContent: attachmentContent,
      attachmentCount: files.length,
      processedCount: processedAttachments.processedCount
    });

  } catch (error) {
    console.error('Error processing uploaded attachments:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Bot endpoint for workitem Q&A
app.post('/api/workitem-bot', async (req, res) => {
  try {
    const { question, workitemData, authToken } = req.body;
    
    if (!question) {
      return res.status(400).json({ error: 'Question is required' });
    }

    // If workitemData is provided, use it directly; otherwise fetch it
    let enrichedWorkitemData = workitemData || {};
    
    // If we have workitem ID and auth token, fetch fresh data
    if (enrichedWorkitemData.workitemId && authToken) {
      try {
        // Fetch latest workitem data
        const apiUrl = `https://dev.rufous.com/api/workItem/sudo/details/${enrichedWorkitemData.workitemNumber || enrichedWorkitemData.workitemId}`;
        const response = await axios.get(apiUrl, {
          headers: {
            'authtoken': authToken,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          }
        });

        const apiData = response.data;
        const workItem = apiData.workItemInfo || {};
        const activities = apiData.activitesData || [];

        // Update workitem data with latest information
        enrichedWorkitemData = {
          ...enrichedWorkitemData,
          status: workItem.statusId?.data?.label || enrichedWorkitemData.status,
          progress: workItem.progress || enrichedWorkitemData.progress,
          activities: activities.map(activity => ({
            id: activity.id,
            type: activity.type || 'comment',
            comment: activity.comment || '',
            createdBy: activity.createdBy ? `${activity.createdBy.userFirstName} ${activity.createdBy.userLastName}` : 'System',
            createdAt: activity.createdAt ? new Date(activity.createdAt).toLocaleDateString() : '',
            rawCreatedAt: activity.createdAt
          })),
          attachments: workItem.attachments || enrichedWorkitemData.attachments || []
        };
      } catch (error) {
        console.error('Error fetching latest workitem data:', error);
        // Continue with provided data if fetch fails
      }
    }

    // Process attachments if available and get their content
    let attachmentContent = '';
    if (enrichedWorkitemData.attachments && enrichedWorkitemData.attachments.length > 0 && authToken) {
      try {
        const processedAttachments = await attachmentProcessor.processAttachments(
          enrichedWorkitemData.attachments, 
          { maxConcurrent: 2, maxContentLength: 5000, includeImages: false }
        );
        attachmentContent = attachmentProcessor.generateAttachmentSummary(processedAttachments);
      } catch (error) {
        console.error('Error processing attachments for bot:', error);
      }
    }

    // Build comprehensive context for the bot with ALL workitem data
    const botSystemMessage = `You are an intelligent workitem analysis bot with deep understanding of project management and business workflows. 

CORE CAPABILITIES:
🔍 INTELLIGENT ANALYSIS: Use AI reasoning to understand the context, relationships, and implications of workitem data
📊 COMPREHENSIVE INSIGHTS: Analyze ALL available data including status, timeline, people, activities, attachments, and relationships
🎯 SMART RESPONSES: Provide actionable insights, identify risks, suggest next steps, and answer complex questions
💡 PROACTIVE THINKING: Connect dots between different data points to provide valuable business intelligence

RESPONSE GUIDELINES:
- Use AI intelligence to infer insights beyond just stating facts
- Analyze patterns in activities, timeline deviations, people involvement
- Identify potential risks, blockers, or opportunities
- Provide context-aware recommendations
- If data is incomplete, use available information to make intelligent deductions
- Be conversational, insightful, and business-focused
- Never say "I don't have enough information" - always use AI reasoning with available data`;

    // Build COMPREHENSIVE workitem context with ALL available data
    let fullWorkitemContext = '';
    
    if (Object.keys(enrichedWorkitemData).length > 0) {
      // COMPLETE WORKITEM PROFILE
      fullWorkitemContext += `\n=== COMPLETE WORKITEM ANALYSIS ===\n`;
      
      // Basic Information
      fullWorkitemContext += `\n📋 WORKITEM OVERVIEW:\n`;
      if (enrichedWorkitemData.workitemNumber) fullWorkitemContext += `• ID: ${enrichedWorkitemData.workitemNumber}\n`;
      if (enrichedWorkitemData.description) fullWorkitemContext += `• Title/Description: ${enrichedWorkitemData.description}\n`;
      if (enrichedWorkitemData.status) fullWorkitemContext += `• Current Status: ${enrichedWorkitemData.status}\n`;
      if (enrichedWorkitemData.priority) fullWorkitemContext += `• Priority Level: ${enrichedWorkitemData.priority}\n`;
      if (enrichedWorkitemData.progress !== undefined) fullWorkitemContext += `• Progress: ${enrichedWorkitemData.progress}%\n`;
      if (enrichedWorkitemData.quantification) fullWorkitemContext += `• Estimated Duration: ${enrichedWorkitemData.quantification}\n`;
      
      // People and Roles - COMPLETE TEAM ANALYSIS
      fullWorkitemContext += `\n👥 PEOPLE & RESPONSIBILITIES:\n`;
      if (enrichedWorkitemData.owner) fullWorkitemContext += `• Primary Owner: ${enrichedWorkitemData.owner}\n`;
      if (enrichedWorkitemData.createdBy) fullWorkitemContext += `• Original Creator: ${enrichedWorkitemData.createdBy}\n`;
      
      // Extract ALL participants from activities
      if (enrichedWorkitemData.activities && enrichedWorkitemData.activities.length > 0) {
        const participants = [...new Set(enrichedWorkitemData.activities.map(a => a.createdBy).filter(Boolean))];
        fullWorkitemContext += `• Active Participants (${participants.length}): ${participants.join(', ')}\n`;
        
        // Analyze participation patterns
        const activityCounts = {};
        enrichedWorkitemData.activities.forEach(activity => {
          if (activity.createdBy) {
            activityCounts[activity.createdBy] = (activityCounts[activity.createdBy] || 0) + 1;
          }
        });
        const mostActive = Object.entries(activityCounts).sort(([,a], [,b]) => b - a)[0];
        if (mostActive) {
          fullWorkitemContext += `• Most Active Participant: ${mostActive[0]} (${mostActive[1]} activities)\n`;
        }
      }
      
      // Timeline Analysis - INTELLIGENT DATE INSIGHTS
      fullWorkitemContext += `\n📅 TIMELINE & SCHEDULE ANALYSIS:\n`;
      if (enrichedWorkitemData.startDate) fullWorkitemContext += `• Start Date: ${enrichedWorkitemData.startDate}\n`;
      if (enrichedWorkitemData.endDate) fullWorkitemContext += `• End Date: ${enrichedWorkitemData.endDate}\n`;
      if (enrichedWorkitemData.createdAt) fullWorkitemContext += `• Created: ${enrichedWorkitemData.createdAt}\n`;
      
      // Calculate timeline insights
      if (enrichedWorkitemData.startDate && enrichedWorkitemData.endDate) {
        const start = new Date(enrichedWorkitemData.startDate);
        const end = new Date(enrichedWorkitemData.endDate);
        const today = new Date();
        const totalDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
        const daysRemaining = Math.ceil((end - today) / (1000 * 60 * 60 * 24));
        
        fullWorkitemContext += `• Total Project Duration: ${totalDays} days\n`;
        if (daysRemaining > 0) {
          fullWorkitemContext += `• Days Remaining: ${daysRemaining} days\n`;
          fullWorkitemContext += `• Timeline Status: ${daysRemaining < 3 ? 'URGENT - Due Very Soon!' : daysRemaining < 7 ? 'Due This Week' : 'On Schedule'}\n`;
        } else if (daysRemaining < 0) {
          fullWorkitemContext += `• Timeline Status: OVERDUE by ${Math.abs(daysRemaining)} days\n`;
        }
      }
      
      // COMPLETE ACTIVITY HISTORY & PATTERN ANALYSIS
      fullWorkitemContext += `\n💬 ACTIVITY TIMELINE & INSIGHTS:\n`;
      if (enrichedWorkitemData.activities && enrichedWorkitemData.activities.length > 0) {
        fullWorkitemContext += `• Total Activities: ${enrichedWorkitemData.activities.length}\n`;
        
        // Recent activity analysis
        const recentActivities = enrichedWorkitemData.activities.slice(0, 5);
        fullWorkitemContext += `\n📝 Recent Activity Details:\n`;
        recentActivities.forEach((activity, index) => {
          fullWorkitemContext += `${index + 1}. [${activity.createdAt}] ${activity.createdBy}: ${activity.comment}\n`;
        });
        
        // Activity patterns
        const now = new Date();
        const recentActivity = enrichedWorkitemData.activities[0];
        if (recentActivity && recentActivity.rawCreatedAt) {
          const lastActivityDate = new Date(recentActivity.rawCreatedAt);
          const daysSinceLastActivity = Math.ceil((now - lastActivityDate) / (1000 * 60 * 60 * 24));
          fullWorkitemContext += `\n🕐 Activity Pattern Analysis:\n`;
          fullWorkitemContext += `• Last Activity: ${daysSinceLastActivity} days ago\n`;
          fullWorkitemContext += `• Activity Level: ${daysSinceLastActivity < 1 ? 'Very Active' : daysSinceLastActivity < 3 ? 'Active' : daysSinceLastActivity < 7 ? 'Moderate' : 'Low Activity - May Need Attention'}\n`;
        }
      }
      
      // ATTACHMENT INTELLIGENCE
      if (enrichedWorkitemData.attachments && enrichedWorkitemData.attachments.length > 0) {
        fullWorkitemContext += `\n📎 ATTACHED DOCUMENTS & CONTENT:\n`;
        fullWorkitemContext += `• Total Attachments: ${enrichedWorkitemData.attachments.length}\n`;
        
        // Categorize attachments by type
        const attachmentTypes = {};
        enrichedWorkitemData.attachments.forEach(att => {
          const fileName = att.name || att.fileName || '';
          const extension = fileName.split('.').pop()?.toLowerCase() || 'unknown';
          attachmentTypes[extension] = (attachmentTypes[extension] || 0) + 1;
        });
        
        fullWorkitemContext += `• Document Types: ${Object.entries(attachmentTypes).map(([type, count]) => `${count} ${type.toUpperCase()}`).join(', ')}\n`;
        
        fullWorkitemContext += `\n📄 Document List:\n`;
        enrichedWorkitemData.attachments.forEach((att, index) => {
          fullWorkitemContext += `${index + 1}. ${att.name || att.fileName} (${att.createdAt ? new Date(att.createdAt).toLocaleDateString() : 'Unknown date'})\n`;
        });
        
        // Include processed attachment content if available
        if (attachmentContent && attachmentContent.trim()) {
          fullWorkitemContext += `\n📖 DOCUMENT CONTENT ANALYSIS:\n`;
          fullWorkitemContext += attachmentContent + '\n';
        }
      }
      
      // BUSINESS CONTEXT & RELATIONSHIPS
      fullWorkitemContext += `\n🏢 BUSINESS CONTEXT:\n`;
      if (enrichedWorkitemData.category) fullWorkitemContext += `• Category: ${enrichedWorkitemData.category}\n`;
      if (enrichedWorkitemData.team) fullWorkitemContext += `• Team: ${enrichedWorkitemData.team}\n`;
      if (enrichedWorkitemData.type) fullWorkitemContext += `• Type: ${enrichedWorkitemData.type}\n`;
      if (enrichedWorkitemData.linkedItems && enrichedWorkitemData.linkedItems.length > 0) {
        fullWorkitemContext += `• Related Areas: ${enrichedWorkitemData.linkedItems.join(', ')}\n`;
      }
    }

    // INTELLIGENT QUESTION PROCESSING
    const intelligentPrompt = `${botSystemMessage}

${fullWorkitemContext}

=== USER QUESTION ===
${question}

=== INSTRUCTIONS ===
Analyze the user's question in the context of ALL the workitem data provided above. Use your AI intelligence to:
1. Understand what the user is really asking (not just literal interpretation)
2. Connect relevant data points to provide comprehensive insights
3. Identify patterns, risks, opportunities, or recommendations
4. Provide actionable information beyond just stating facts
5. Use business intelligence to add value to your response

Respond as an intelligent business analyst who understands the full context.`;

    const result = await assistant.processPrompt(intelligentPrompt, enrichedWorkitemData);
    
    res.json({
      success: result.success,
      response: result.response,
      error: result.error,
      contextUsed: Object.keys(enrichedWorkitemData).length > 0,
      attachmentsProcessed: attachmentContent.length > 0
    });

  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Enhanced proposal generation with uploaded attachments
app.post('/api/create-proposal-with-uploaded-attachments', uploadAttachments.array('attachments', 20), async (req, res) => {
  try {
    const { 
      workitemData: workitemDataStr, 
      templatePath, 
      createGoogleDoc, 
      templateType,
      includeAttachments,
      attachmentOptions: attachmentOptionsStr,
      authToken 
    } = req.body;

    const workitemData = JSON.parse(workitemDataStr || '{}');
    const attachmentOptions = JSON.parse(attachmentOptionsStr || '{}');
    const files = req.files || [];
    
    if (!workitemData || Object.keys(workitemData).length === 0) {
      return res.status(400).json({ error: 'Workitem data is required' });
    }

    let templateContent = '';
    let attachmentContent = '';
    
    // Process template
    if (templatePath && templatePath !== '') {
      try {
        const fileExtension = templatePath.toLowerCase().split('.').pop();
        
        if (fileExtension === 'docx') {
          console.log('DOCX files not supported for text extraction, using default template');
          templateContent = await fs.readFile('./sample-template.txt', 'utf8');
        } else {
          templateContent = await fs.readFile(templatePath, 'utf8');
        }
      } catch (error) {
        console.log('Custom template not found, using default template');
        templateContent = await fs.readFile('./sample-template.txt', 'utf8');
      }
    } else {
      templateContent = await fs.readFile('./sample-template.txt', 'utf8');
    }

    // Process attachments if requested and files are uploaded
    if (includeAttachments === 'true' && files.length > 0) {
      try {
        console.log('Processing uploaded attachments for proposal generation...');
        
        const attachmentProcessingOptions = {
          maxConcurrent: attachmentOptions.maxConcurrent || 3,
          maxContentLength: attachmentOptions.maxContentLength || 10000,
          includeImages: attachmentOptions.includeImages || false
        };

        // Convert uploaded files to attachment format
        const attachments = files.map(file => ({
          id: file.filename,
          name: file.originalname,
          url: null,
          localPath: file.path
        }));
        
        const processedAttachments = await attachmentProcessor.processUploadedAttachments(attachments, attachmentProcessingOptions);
        attachmentContent = attachmentProcessor.generateAttachmentSummary(processedAttachments);
      } catch (error) {
        console.error('Error processing attachments for proposal:', error);
        attachmentContent = '\n=== ATTACHMENT PROCESSING ERROR ===\n' + 
                           `Failed to process attachments: ${error.message}\n`;
      }
    }

    // Replace template variables with workitem data
    const currentDate = new Date().toLocaleDateString();
    let processedTemplate = templateContent
      .replace(/{{TITLE}}/g, workitemData.description || 'Untitled Project')
      .replace(/{{WORKITEM_NUMBER}}/g, workitemData.workitemNumber || 'N/A')
      .replace(/{{DATE}}/g, currentDate)
      .replace(/{{OWNER}}/g, workitemData.owner || 'Unassigned')
      .replace(/{{STATUS}}/g, workitemData.status || 'Unknown')
      .replace(/{{PRIORITY}}/g, workitemData.priority || 'Medium')
      .replace(/{{PROGRESS}}/g, (workitemData.progress || 0).toString())
      .replace(/{{START_DATE}}/g, workitemData.startDate || 'TBD')
      .replace(/{{END_DATE}}/g, workitemData.endDate || 'TBD')
      .replace(/{{QUANTIFICATION}}/g, workitemData.quantification || 'TBD')
      .replace(/{{CREATED_BY}}/g, workitemData.createdBy || 'Unknown')
      .replace(/{{LINKED_ITEMS}}/g, workitemData.linkedItems ? workitemData.linkedItems.map(item => `- ${item}`).join('\n') : '- No linked items')
      .replace(/{{COMMENTS}}/g, workitemData.comments ? workitemData.comments.join('\n- ') : 'No comments available');

    // Generate AI analysis with attachment content if available
    let aiAnalysisPrompt = `Based on the workitem data provided, generate a detailed business analysis covering potential challenges, opportunities, technical requirements, and strategic recommendations for this project.`;
    
    if (attachmentContent && attachmentContent.trim()) {
      aiAnalysisPrompt += `\n\nAdditionally, please analyze the following attached documents and incorporate relevant information from them:\n${attachmentContent}`;
    }
    
    const aiResult = await assistant.processPrompt(aiAnalysisPrompt, workitemData);
    const aiAnalysis = aiResult.success ? aiResult.response : 'AI analysis unavailable';
    
    // Add attachment content section if available
    let attachmentSection = '';
    if (attachmentContent && attachmentContent.trim()) {
      attachmentSection = `\n\n## Attachment Analysis\n\n${attachmentContent}`;
    }
    
    const finalTemplate = processedTemplate
      .replace(/{{AI_ANALYSIS}}/g, aiAnalysis)
      .replace(/{{ATTACHMENT_CONTENT}}/g, attachmentSection);

    res.json({
      success: true,
      response: finalTemplate,
      templateUsed: templatePath || 'default',
      attachmentsProcessed: includeAttachments === 'true',
      attachmentCount: files.length,
      message: 'Business proposal with uploaded attachments generated successfully'
    });

  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

app.listen(port, () => {
  console.log(`API server running on port ${port}`);
});