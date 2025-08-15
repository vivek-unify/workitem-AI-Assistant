const { google } = require('googleapis');
const axios = require('axios');
const fs = require('fs');

class GoogleServices {
  constructor() {
    this.auth = null;
    this.drive = null;
    this.docs = null;
  }

  async authenticate(serviceAccountPath) {
    try {
      // Try service account first if file exists
      if (fs.existsSync(serviceAccountPath)) {
        const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath));
        
        this.auth = new google.auth.JWT({
          email: serviceAccount.client_email,
          key: serviceAccount.private_key,
          scopes: [
            'https://www.googleapis.com/auth/drive',
            'https://www.googleapis.com/auth/documents'
          ],
          subject: serviceAccount.client_email // Use the service account itself
        });

        this.drive = google.drive({ version: 'v3', auth: this.auth });
        this.docs = google.docs({ version: 'v1', auth: this.auth });
        
        console.log('Google Services authenticated with service account');
        return true;
      }
      
      // Try API key authentication
      const apiKey = process.env.GOOGLE_API_KEY;
      if (apiKey) {
        this.drive = google.drive({ version: 'v3', auth: apiKey });
        this.docs = google.docs({ version: 'v1', auth: apiKey });
        
        console.log('Google Services authenticated with API key');
        return true;
      }
      
      // No authentication available
      console.log('No Google credentials found, Google features will be disabled');
      this.drive = null;
      this.docs = null;
      return false;
    } catch (error) {
      console.error('Error authenticating with Google APIs:', error);
      this.drive = null;
      this.docs = null;
      return false;
    }
  }

  isAuthenticated() {
    return this.drive !== null && this.docs !== null;
  }

  async getWorkitemAttachments(attachmentIds) {
    if (!this.isAuthenticated()) {
      console.log('Google Drive not authenticated, skipping attachments');
      return [];
    }

    try {
      const files = [];
      
      for (const fileId of attachmentIds) {
        try {
          const file = await this.drive.files.get({
            fileId: fileId,
            fields: 'id, name, mimeType, webViewLink, size, thumbnailLink'
          });
          
          files.push(file.data);
        } catch (error) {
          console.error(`Error fetching file ${fileId}:`, error.message);
        }
      }
      
      return files;
    } catch (error) {
      console.error('Error getting workitem attachments:', error);
      return [];
    }
  }

  async downloadFileContent(fileId) {
    if (!this.isAuthenticated()) {
      console.log('Google Drive not authenticated, cannot download file content');
      return '';
    }

    try {
      const file = await this.drive.files.get({
        fileId: fileId,
        fields: 'mimeType'
      });

      let content = '';
      
      if (file.data.mimeType === 'application/vnd.google-apps.document') {
        // Google Docs - export as plain text
        const response = await this.drive.files.export({
          fileId: fileId,
          mimeType: 'text/plain'
        });
        content = response.data;
      } else if (file.data.mimeType === 'text/plain' || file.data.mimeType === 'text/markdown') {
        // Plain text files
        const response = await this.drive.files.get({
          fileId: fileId,
          alt: 'media'
        });
        content = response.data;
      }
      
      return content;
    } catch (error) {
      console.error('Error downloading file content:', error);
      return '';
    }
  }

  async createGoogleDoc(title, content) {
    if (!this.isAuthenticated()) {
      throw new Error('Google Docs not authenticated. Please set up service account credentials.');
    }

    try {
      // Create new document
      const doc = await this.docs.documents.create({
        requestBody: {
          title: title
        }
      });

      const documentId = doc.data.documentId;

      // Add content to document if provided
      if (content) {
        await this.docs.documents.batchUpdate({
          documentId: documentId,
          requestBody: {
            requests: [
              {
                insertText: {
                  location: {
                    index: 1,
                  },
                  text: content
                }
              }
            ]
          }
        });
      }

      // Get the document URL
      const docUrl = `https://docs.google.com/document/d/${documentId}/edit`;

      return {
        documentId,
        url: docUrl,
        title: title
      };
    } catch (error) {
      console.error('Error creating Google Doc:', error);
      throw error;
    }
  }

  async createProposalFromTemplate(templateContent, workitemData, geminiContent) {
    try {
      // Replace template placeholders with workitem data
      let proposalContent = templateContent;
      
      const replacements = {
        '{{TITLE}}': workitemData.description || 'Untitled Workitem',
        '{{WORKITEM_NUMBER}}': workitemData.workitemNumber || 'N/A',
        '{{OWNER}}': workitemData.owner || 'Unassigned',
        '{{STATUS}}': workitemData.status || 'Unknown',
        '{{PRIORITY}}': workitemData.priority || 'Medium',
        '{{START_DATE}}': workitemData.startDate || 'Not specified',
        '{{END_DATE}}': workitemData.endDate || 'Not specified',
        '{{PROGRESS}}': workitemData.progress || 0,
        '{{QUANTIFICATION}}': workitemData.quantification || 'Not specified',
        '{{LINKED_ITEMS}}': workitemData.linkedItems?.join(', ') || 'None',
        '{{COMMENTS}}': workitemData.comments?.join('\n- ') || 'No comments',
        '{{CREATED_BY}}': workitemData.createdBy || 'Unknown',
        '{{DATE}}': new Date().toLocaleDateString(),
        '{{AI_ANALYSIS}}': geminiContent || 'No AI analysis available'
      };

      for (const [placeholder, value] of Object.entries(replacements)) {
        proposalContent = proposalContent.replace(new RegExp(placeholder, 'g'), String(value));
      }

      const title = `Proposal - ${workitemData.description || workitemData.workitemNumber || 'Workitem'}`;
      
      return await this.createGoogleDoc(title, proposalContent);
    } catch (error) {
      console.error('Error creating proposal from template:', error);
      throw error;
    }
  }

  async shareDocument(documentId, email, role = 'writer') {
    try {
      await this.drive.permissions.create({
        fileId: documentId,
        requestBody: {
          role: role,
          type: 'user',
          emailAddress: email
        }
      });
      
      return true;
    } catch (error) {
      console.error('Error sharing document:', error);
      throw error;
    }
  }

  async searchWeb(query, numResults = 5) {
    try {
      const searchApiKey = process.env.GOOGLE_SEARCH_API_KEY;
      const searchEngineId = process.env.GOOGLE_SEARCH_ENGINE_ID;
      
      if (!searchApiKey || !searchEngineId) {
        console.log('Google Search not configured, skipping web search');
        return [];
      }

      const url = `https://www.googleapis.com/customsearch/v1?key=${searchApiKey}&cx=${searchEngineId}&q=${encodeURIComponent(query)}&num=${numResults}`;
      
      const response = await axios.get(url);
      
      if (response.data && response.data.items) {
        return response.data.items.map(item => ({
          title: item.title,
          link: item.link,
          snippet: item.snippet,
          displayLink: item.displayLink
        }));
      }
      
      return [];
    } catch (error) {
      console.error('Error performing web search:', error);
      return [];
    }
  }

  async enhanceProposalWithResearch(workitemData, proposalContent) {
    try {
      // Generate search queries based on workitem data
      const searchQueries = [
        `${workitemData.description} best practices`,
        `${workitemData.description} implementation guide`,
        `${workitemData.linkedItems?.join(' ')} project examples`
      ].filter(query => query.trim().length > 10);

      let researchContent = '';
      
      for (const query of searchQueries) {
        const results = await this.searchWeb(query, 3);
        if (results.length > 0) {
          researchContent += `\n\n## Research: ${query}\n\n`;
          results.forEach((result, index) => {
            researchContent += `${index + 1}. **${result.title}**\n   ${result.snippet}\n   Source: ${result.displayLink}\n\n`;
          });
        }
      }

      if (researchContent) {
        return proposalContent + '\n\n---\n\n# Additional Research\n' + researchContent;
      }
      
      return proposalContent;
    } catch (error) {
      console.error('Error enhancing proposal with research:', error);
      return proposalContent;
    }
  }
}

module.exports = GoogleServices;