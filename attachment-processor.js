const fs = require('fs').promises;
const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const XLSX = require('xlsx');
const axios = require('axios');

class AttachmentProcessor {
  constructor() {
    this.supportedTypes = {
      pdf: ['.pdf'],
      word: ['.docx', '.doc'],
      text: ['.txt', '.md'],
      excel: ['.xlsx', '.xls', '.csv'],
      image: ['.jpg', '.jpeg', '.png', '.gif', '.bmp']
    };
  }

  /**
   * Determine file type based on extension
   */
  getFileType(filename) {
    const ext = path.extname(filename).toLowerCase();
    
    for (const [type, extensions] of Object.entries(this.supportedTypes)) {
      if (extensions.includes(ext)) {
        return type;
      }
    }
    
    return 'unknown';
  }

  /**
   * Extract text from PDF files
   */
  async extractFromPDF(filePath) {
    try {
      console.log(`Extracting text from PDF: ${filePath}`);
      const fileBuffer = await fs.readFile(filePath);
      const pdfData = await pdfParse(fileBuffer);
      
      return {
        success: true,
        content: pdfData.text,
        metadata: {
          pages: pdfData.numpages,
          info: pdfData.info
        }
      };
    } catch (error) {
      console.error(`Error extracting PDF content: ${error.message}`);
      return {
        success: false,
        error: error.message,
        content: ''
      };
    }
  }

  /**
   * Extract text from Word documents (.docx)
   */
  async extractFromWord(filePath) {
    try {
      console.log(`Extracting text from Word document: ${filePath}`);
      const result = await mammoth.extractRawText({ path: filePath });
      
      return {
        success: true,
        content: result.value,
        metadata: {
          messages: result.messages
        }
      };
    } catch (error) {
      console.error(`Error extracting Word content: ${error.message}`);
      return {
        success: false,
        error: error.message,
        content: ''
      };
    }
  }

  /**
   * Extract text from plain text files
   */
  async extractFromText(filePath) {
    try {
      console.log(`Reading text file: ${filePath}`);
      const content = await fs.readFile(filePath, 'utf8');
      
      return {
        success: true,
        content: content,
        metadata: {
          encoding: 'utf8'
        }
      };
    } catch (error) {
      console.error(`Error reading text file: ${error.message}`);
      return {
        success: false,
        error: error.message,
        content: ''
      };
    }
  }

  /**
   * Extract text from Excel files
   */
  async extractFromExcel(filePath) {
    try {
      console.log(`Extracting data from Excel file: ${filePath}`);
      const workbook = XLSX.readFile(filePath);
      let allContent = '';
      
      workbook.SheetNames.forEach(sheetName => {
        const sheet = workbook.Sheets[sheetName];
        const sheetData = XLSX.utils.sheet_to_csv(sheet);
        allContent += `\n=== Sheet: ${sheetName} ===\n${sheetData}\n`;
      });
      
      return {
        success: true,
        content: allContent,
        metadata: {
          sheets: workbook.SheetNames
        }
      };
    } catch (error) {
      console.error(`Error extracting Excel content: ${error.message}`);
      return {
        success: false,
        error: error.message,
        content: ''
      };
    }
  }

  /**
   * Process image files (metadata only)
   */
  async processImage(filePath) {
    try {
      console.log(`Processing image file: ${filePath}`);
      const stats = await fs.stat(filePath);
      
      return {
        success: true,
        content: `[IMAGE FILE: ${path.basename(filePath)} - Size: ${(stats.size / 1024).toFixed(2)} KB]`,
        metadata: {
          size: stats.size,
          type: 'image'
        }
      };
    } catch (error) {
      console.error(`Error processing image: ${error.message}`);
      return {
        success: false,
        error: error.message,
        content: ''
      };
    }
  }

  /**
   * Download file from URL and save to temporary location
   */
  async downloadFile(url, filename) {
    try {
      console.log(`Downloading file from URL: ${url}`);
      const response = await axios({
        method: 'GET',
        url: url,
        responseType: 'stream'
      });

      const tempDir = './temp_attachments';
      
      // Create temp directory if it doesn't exist
      try {
        await fs.access(tempDir);
      } catch {
        await fs.mkdir(tempDir, { recursive: true });
      }

      const tempFilePath = path.join(tempDir, filename);
      const writer = require('fs').createWriteStream(tempFilePath);
      
      response.data.pipe(writer);
      
      return new Promise((resolve, reject) => {
        writer.on('finish', () => resolve(tempFilePath));
        writer.on('error', reject);
      });
    } catch (error) {
      console.error(`Error downloading file: ${error.message}`);
      throw error;
    }
  }

  /**
   * Clean up temporary files
   */
  async cleanupTempFile(filePath) {
    try {
      await fs.unlink(filePath);
      console.log(`Cleaned up temp file: ${filePath}`);
    } catch (error) {
      console.error(`Error cleaning up temp file: ${error.message}`);
    }
  }

  /**
   * Extract content from a single attachment
   */
  async processAttachment(attachment) {
    let tempFilePath = null;
    
    try {
      const { name, url, id } = attachment;
      const fileType = this.getFileType(name);
      
      console.log(`Processing attachment: ${name} (Type: ${fileType})`);
      
      // Skip unsupported file types
      if (fileType === 'unknown') {
        return {
          id: id,
          name: name,
          success: false,
          error: 'Unsupported file type',
          content: `[UNSUPPORTED FILE: ${name}]`,
          fileType: fileType
        };
      }

      // Download file if URL is provided
      if (url) {
        tempFilePath = await this.downloadFile(url, `${id}_${name}`);
      } else {
        throw new Error('No URL provided for attachment');
      }

      let result;
      
      // Process file based on type
      switch (fileType) {
        case 'pdf':
          result = await this.extractFromPDF(tempFilePath);
          break;
        case 'word':
          result = await this.extractFromWord(tempFilePath);
          break;
        case 'text':
          result = await this.extractFromText(tempFilePath);
          break;
        case 'excel':
          result = await this.extractFromExcel(tempFilePath);
          break;
        case 'image':
          result = await this.processImage(tempFilePath);
          break;
        default:
          result = {
            success: false,
            error: 'Unsupported file type',
            content: ''
          };
      }

      return {
        id: id,
        name: name,
        fileType: fileType,
        success: result.success,
        content: result.content,
        error: result.error || null,
        metadata: result.metadata || {}
      };

    } catch (error) {
      console.error(`Error processing attachment ${attachment.name}: ${error.message}`);
      return {
        id: attachment.id,
        name: attachment.name,
        success: false,
        error: error.message,
        content: `[ERROR PROCESSING: ${attachment.name}]`,
        fileType: 'unknown'
      };
    } finally {
      // Clean up temporary file
      if (tempFilePath) {
        await this.cleanupTempFile(tempFilePath);
      }
    }
  }

  /**
   * Extract content from a single uploaded attachment (local file)
   */
  async processUploadedAttachment(attachment) {
    try {
      const { name, localPath, id } = attachment;
      const fileType = this.getFileType(name);
      
      console.log(`Processing uploaded attachment: ${name} (Type: ${fileType})`);
      
      // Skip unsupported file types
      if (fileType === 'unknown') {
        return {
          id: id,
          name: name,
          success: false,
          error: 'Unsupported file type',
          content: `[UNSUPPORTED FILE: ${name}]`,
          fileType: fileType
        };
      }

      let result;
      
      // Process file based on type
      switch (fileType) {
        case 'pdf':
          result = await this.extractFromPDF(localPath);
          break;
        case 'word':
          result = await this.extractFromWord(localPath);
          break;
        case 'text':
          result = await this.extractFromText(localPath);
          break;
        case 'excel':
          result = await this.extractFromExcel(localPath);
          break;
        case 'image':
          result = await this.processImage(localPath);
          break;
        default:
          result = {
            success: false,
            error: 'Unsupported file type',
            content: ''
          };
      }

      return {
        id: id,
        name: name,
        fileType: fileType,
        success: result.success,
        content: result.content,
        error: result.error || null,
        metadata: result.metadata || {}
      };

    } catch (error) {
      console.error(`Error processing uploaded attachment ${attachment.name}: ${error.message}`);
      return {
        id: attachment.id,
        name: attachment.name,
        success: false,
        error: error.message,
        content: `[ERROR PROCESSING: ${attachment.name}]`,
        fileType: 'unknown'
      };
    }
  }

  /**
   * Process multiple attachments
   */
  async processAttachments(attachments, options = {}) {
    const {
      maxConcurrent = 3,
      maxContentLength = 10000,
      includeImages = false
    } = options;

    if (!attachments || attachments.length === 0) {
      return {
        success: true,
        processedCount: 0,
        results: [],
        summary: 'No attachments to process'
      };
    }

    console.log(`Processing ${attachments.length} attachments...`);
    
    const results = [];
    const chunks = [];
    
    // Process attachments in chunks to avoid overwhelming the system
    for (let i = 0; i < attachments.length; i += maxConcurrent) {
      chunks.push(attachments.slice(i, i + maxConcurrent));
    }

    for (const chunk of chunks) {
      const chunkPromises = chunk.map(attachment => this.processAttachment(attachment));
      const chunkResults = await Promise.all(chunkPromises);
      results.push(...chunkResults);
    }

    // Filter and summarize results
    const successfulResults = results.filter(r => r.success);
    const failedResults = results.filter(r => !r.success);
    
    // Prepare content summary
    let combinedContent = '';
    let contentSummary = {
      totalFiles: results.length,
      successful: successfulResults.length,
      failed: failedResults.length,
      fileTypes: {}
    };

    successfulResults.forEach(result => {
      // Count file types
      contentSummary.fileTypes[result.fileType] = (contentSummary.fileTypes[result.fileType] || 0) + 1;
      
      // Skip images unless explicitly requested
      if (result.fileType === 'image' && !includeImages) {
        return;
      }
      
      // Add content with length limit
      let content = result.content || '';
      if (content.length > maxContentLength) {
        content = content.substring(0, maxContentLength) + '\n\n[... Content truncated for length ...]';
      }
      
      combinedContent += `\n\n=== ${result.name} (${result.fileType.toUpperCase()}) ===\n${content}`;
    });

    // Add failed files summary
    if (failedResults.length > 0) {
      combinedContent += '\n\n=== FAILED TO PROCESS ===\n';
      failedResults.forEach(result => {
        combinedContent += `- ${result.name}: ${result.error}\n`;
      });
    }

    return {
      success: true,
      processedCount: results.length,
      results: results,
      combinedContent: combinedContent,
      summary: contentSummary,
      errors: failedResults.map(r => ({ name: r.name, error: r.error }))
    };
  }

  /**
   * Generate attachment summary for AI processing
   */
  generateAttachmentSummary(processedAttachments) {
    if (!processedAttachments || !processedAttachments.success) {
      return 'No attachments were processed successfully.';
    }

    const { summary, combinedContent } = processedAttachments;
    let summaryText = `\n=== ATTACHMENT ANALYSIS ===\n`;
    summaryText += `Total Files: ${summary.totalFiles}\n`;
    summaryText += `Successfully Processed: ${summary.successful}\n`;
    summaryText += `Failed: ${summary.failed}\n`;
    
    if (Object.keys(summary.fileTypes).length > 0) {
      summaryText += `File Types: ${Object.entries(summary.fileTypes).map(([type, count]) => `${count} ${type}`).join(', ')}\n`;
    }
    
    summaryText += `\n=== EXTRACTED CONTENT ===\n`;
    summaryText += combinedContent;
    
    return summaryText;
  }

  /**
   * Process multiple uploaded attachments (local files)
   */
  async processUploadedAttachments(attachments, options = {}) {
    const {
      maxConcurrent = 3,
      maxContentLength = 10000,
      includeImages = false
    } = options;

    if (!attachments || attachments.length === 0) {
      return {
        success: true,
        processedCount: 0,
        results: [],
        summary: 'No attachments to process'
      };
    }

    console.log(`Processing ${attachments.length} uploaded attachments...`);
    
    const results = [];
    const chunks = [];
    
    // Process attachments in chunks to avoid overwhelming the system
    for (let i = 0; i < attachments.length; i += maxConcurrent) {
      chunks.push(attachments.slice(i, i + maxConcurrent));
    }

    for (const chunk of chunks) {
      const chunkPromises = chunk.map(attachment => this.processUploadedAttachment(attachment));
      const chunkResults = await Promise.all(chunkPromises);
      results.push(...chunkResults);
    }

    // Filter and summarize results
    const successfulResults = results.filter(r => r.success);
    const failedResults = results.filter(r => !r.success);
    
    // Prepare content summary
    let combinedContent = '';
    let contentSummary = {
      totalFiles: results.length,
      successful: successfulResults.length,
      failed: failedResults.length,
      fileTypes: {}
    };

    successfulResults.forEach(result => {
      // Count file types
      contentSummary.fileTypes[result.fileType] = (contentSummary.fileTypes[result.fileType] || 0) + 1;
      
      // Skip images unless explicitly requested
      if (result.fileType === 'image' && !includeImages) {
        return;
      }
      
      // Add content with length limit
      let content = result.content || '';
      if (content.length > maxContentLength) {
        content = content.substring(0, maxContentLength) + '\n\n[... Content truncated for length ...]';
      }
      
      combinedContent += `\n\n=== ${result.name} (${result.fileType.toUpperCase()}) ===\n${content}`;
    });

    // Add failed files summary
    if (failedResults.length > 0) {
      combinedContent += '\n\n=== FAILED TO PROCESS ===\n';
      failedResults.forEach(result => {
        combinedContent += `- ${result.name}: ${result.error}\n`;
      });
    }

    return {
      success: true,
      processedCount: results.length,
      results: results,
      combinedContent: combinedContent,
      summary: contentSummary,
      errors: failedResults.map(r => ({ name: r.name, error: r.error }))
    };
  }
}

module.exports = AttachmentProcessor;