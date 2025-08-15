import React, { useState } from 'react';
import axios from 'axios';
import './WorkitemAssistant.css';

interface WorkitemData {
  description: string;
  linkedItems: string[];
  comments: string[];
  status: string;
  priority: string;
  owner?: string;
  workitemNumber?: string;
  startDate?: string;
  endDate?: string;
  progress?: number;
  quantification?: string;
  createdBy?: string;
  attachments?: any[];
  linkedWorkitems?: LinkedWorkitem[];
  workitemId?: string;
  activities?: any[];
}

interface LinkedWorkitem {
  id: string;
  title: string;
  relationship: string;
  status: string;
  depth?: number;
}

interface ApiResponse {
  success: boolean;
  response: string;
  error?: string;
}

const WorkitemAssistant: React.FC = () => {
  const [workitemData, setWorkitemData] = useState<WorkitemData>({
    description: '',
    linkedItems: [],
    comments: [],
    status: '',
    priority: ''
  });
  
  const [workitemNumber, setWorkitemNumber] = useState('');
  const [authToken, setAuthToken] = useState('');
  const [fetchLoading, setFetchLoading] = useState(false);
  const [response, setResponse] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'summary' | 'proposal' | 'templates' | 'bot'>('summary');
  const [botQuestion, setBotQuestion] = useState('');
  const [botLoading, setBotLoading] = useState(false);
  const [templateFile, setTemplateFile] = useState<File | null>(null);
  const [templatePath, setTemplatePath] = useState('');
  const [createGoogleDoc, setCreateGoogleDoc] = useState(false);
  const [googleDocUrl, setGoogleDocUrl] = useState('');
  const [availableTemplates, setAvailableTemplates] = useState<any[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('');
  const [attachmentProcessing, setAttachmentProcessing] = useState({
    enabled: false,
    includeImages: false,
    maxContentLength: 10000,
    maxConcurrent: 3
  });
  const [uploadedAttachments, setUploadedAttachments] = useState<File[]>([]);
  const [attachmentPreviews, setAttachmentPreviews] = useState<any[]>([]);

  const handleInputChange = (field: keyof WorkitemData, value: string | string[]) => {
    setWorkitemData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleArrayInput = (field: 'linkedItems' | 'comments', value: string) => {
    const items = value.split(',').map(item => item.trim()).filter(item => item);
    handleInputChange(field, items);
  };

  const loadAvailableTemplates = async () => {
    try {
      const result = await axios.get('http://localhost:3001/api/templates');
      if (result.data.success) {
        setAvailableTemplates(result.data.templates);
        if (result.data.templates.length > 0) {
          setSelectedTemplate(result.data.templates[0].path);
        }
      }
    } catch (error) {
      console.error('Error loading templates:', error);
    }
  };

  React.useEffect(() => {
    loadAvailableTemplates();
  }, []);

  const handleAttachmentUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      const newFiles = Array.from(files);
      setUploadedAttachments(prev => [...prev, ...newFiles]);
      
      // Generate previews
      const newPreviews = newFiles.map(file => ({
        name: file.name,
        size: file.size,
        type: file.type,
        lastModified: file.lastModified
      }));
      setAttachmentPreviews(prev => [...prev, ...newPreviews]);
    }
  };

  const removeAttachment = (index: number) => {
    setUploadedAttachments(prev => prev.filter((_, i) => i !== index));
    setAttachmentPreviews(prev => prev.filter((_, i) => i !== index));
  };

  const processUploadedAttachments = async () => {
    if (uploadedAttachments.length === 0) {
      setResponse('Please upload at least one attachment to process');
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      
      // Append all files
      uploadedAttachments.forEach((file, index) => {
        formData.append('attachments', file);
      });
      
      // Append processing options
      formData.append('options', JSON.stringify({
        maxConcurrent: attachmentProcessing.maxConcurrent,
        maxContentLength: attachmentProcessing.maxContentLength,
        includeImages: attachmentProcessing.includeImages
      }));

      const result = await axios.post('http://localhost:3001/api/process-uploaded-attachments', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      
      if (result.data.success) {
        let responseText = `Attachment Processing Complete!\n\n`;
        responseText += `Total Attachments: ${result.data.attachmentCount}\n`;
        responseText += `Successfully Processed: ${result.data.processedCount}\n`;
        
        if (result.data.processedAttachments?.summary) {
          const summary = result.data.processedAttachments.summary;
          responseText += `File Types: ${Object.entries(summary.fileTypes || {}).map(([type, count]) => `${count} ${type}`).join(', ')}\n`;
          responseText += `Failed: ${summary.failed}\n`;
        }
        
        responseText += `\n=== Processed Content Preview ===\n`;
        responseText += result.data.attachmentContent.substring(0, 2000);
        if (result.data.attachmentContent.length > 2000) {
          responseText += '\n\n[... Content truncated for preview ...]';
        }
        
        setResponse(responseText);
      } else {
        setResponse(`Error processing attachments: ${result.data.error}`);
      }
    } catch (error) {
      setResponse(`Network error processing attachments: ${error}`);
    }
    setLoading(false);
  };

  const fetchWorkitemDetails = async () => {
    if (!workitemNumber.trim() || !authToken.trim()) {
      setResponse('Please enter both workitem number and auth token');
      return;
    }

    setFetchLoading(true);
    try {
      const result = await axios.post('http://localhost:3001/api/fetch-workitem', {
        workitemNumber: workitemNumber.trim(),
        authToken: authToken.trim()
      });

      if (result.data.success) {
        const data = result.data.workitemData;
        setWorkitemData({
          description: data.description || '',
          linkedItems: data.linkedItems || [],
          comments: data.comments || [],
          status: data.status || '',
          priority: data.priority || '',
          owner: data.owner || '',
          workitemNumber: data.workitemNumber || '',
          startDate: data.startDate || '',
          endDate: data.endDate || '',
          progress: data.progress || 0,
          quantification: data.quantification || '',
          createdBy: data.createdBy || '',
          attachments: data.attachments || [],
          linkedWorkitems: data.linkedWorkitems || [],
          workitemId: data.workitemId || '',
          activities: data.activities || []
        });
        
        // Fetch Google Drive attachments if available
        if (data.attachments && data.attachments.length > 0) {
          fetchGoogleDriveAttachments(data.attachments);
        }
        
        setResponse(`Workitem ${data.workitemNumber} loaded successfully!\n\nTitle: ${data.description}\nOwner: ${data.owner}\nStatus: ${data.status}\nProgress: ${data.progress}%\nDuration: ${data.startDate} - ${data.endDate}\nAttachments: ${data.attachments?.length || 0} files\nLinked Workitems: ${data.linkedWorkitems?.length || 0} items`);
      } else {
        setResponse(`Error fetching workitem: ${result.data.error}`);
      }
    } catch (error) {
      setResponse(`Network error: ${error}`);
    }
    setFetchLoading(false);
  };

  const fetchGoogleDriveAttachments = async (attachmentIds: string[]) => {
    try {
      const result = await axios.post('http://localhost:3001/api/google/attachments', {
        attachmentIds
      });
      
      if (result.data.success) {
        console.log('Google Drive attachments fetched:', result.data.files);
      }
    } catch (error) {
      console.error('Error fetching Google Drive attachments:', error);
    }
  };

  const uploadTemplate = async () => {
    if (!templateFile) return;

    const formData = new FormData();
    formData.append('template', templateFile);

    try {
      const result = await axios.post('http://localhost:3001/api/upload-template', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      if (result.data.success) {
        setTemplatePath(result.data.templatePath);
        setResponse(`Template "${result.data.templateName}" uploaded successfully!`);
      } else {
        setResponse(`Error uploading template: ${result.data.error}`);
      }
    } catch (error) {
      setResponse(`Upload error: ${error}`);
    }
  };

  const createProposalWithTemplate = async () => {
    setLoading(true);
    try {
      const formData = new FormData();
      
      // Add workitem data
      formData.append('workitemData', JSON.stringify(workitemData));
      formData.append('templatePath', selectedTemplate || templatePath || '');
      formData.append('createGoogleDoc', createGoogleDoc.toString());
      formData.append('templateType', 'comprehensive');
      formData.append('includeAttachments', attachmentProcessing.enabled.toString());
      formData.append('attachmentOptions', JSON.stringify({
        maxConcurrent: attachmentProcessing.maxConcurrent,
        maxContentLength: attachmentProcessing.maxContentLength,
        includeImages: attachmentProcessing.includeImages
      }));
      formData.append('authToken', authToken.trim());

      // Add uploaded attachments if enabled
      if (attachmentProcessing.enabled && uploadedAttachments.length > 0) {
        uploadedAttachments.forEach((file) => {
          formData.append('attachments', file);
        });
      }

      const result = await axios.post('http://localhost:3001/api/create-proposal-with-uploaded-attachments', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      
      if (result.data.success) {
        let responseText = result.data.response;
        
        if (result.data.googleDoc) {
          setGoogleDocUrl(result.data.googleDoc.url);
          responseText += `\n\n🎉 Google Doc created successfully!\nDocument: ${result.data.googleDoc.title}\nURL: ${result.data.googleDoc.url}`;
        }
        
        if (result.data.googleDocError) {
          responseText += `\n\n⚠️ Google Doc creation failed: ${result.data.googleDocError}`;
        }
        
        setResponse(responseText);
      } else {
        setResponse(`Error: ${result.data.error}`);
      }
    } catch (error) {
      setResponse(`Network error: ${error}`);
    }
    setLoading(false);
  };


  const createProposal = async () => {
    setLoading(true);
    try {
      const result = await axios.post<ApiResponse>('http://localhost:3001/api/create-proposal', {
        workitemData,
        templateType: 'comprehensive',
        authToken: authToken.trim()
      });
      
      if (result.data.success) {
        setResponse(result.data.response);
      } else {
        setResponse(`Error: ${result.data.error}`);
      }
    } catch (error) {
      setResponse(`Network error: ${error}`);
    }
    setLoading(false);
  };

  const summarizeWorkitem = async () => {
    setLoading(true);
    try {
      const result = await axios.post<ApiResponse>('http://localhost:3001/api/summarize-workitem', {
        workitemData
      });
      
      if (result.data.success) {
        setResponse(result.data.response);
      } else {
        setResponse(`Error: ${result.data.error}`);
      }
    } catch (error) {
      setResponse(`Network error: ${error}`);
    }
    setLoading(false);
  };

  const askBot = async () => {
    if (!botQuestion.trim()) {
      setResponse('Please enter a question to ask the bot.');
      return;
    }

    setBotLoading(true);
    try {
      const result = await axios.post('http://localhost:3001/api/workitem-bot', {
        question: botQuestion,
        workitemData,
        authToken: authToken.trim()
      });
      
      if (result.data.success) {
        let responseText = result.data.response;
        
        if (result.data.contextUsed) {
          responseText += '\n\n📋 Answer based on current workitem data';
        }
        
        if (result.data.attachmentsProcessed) {
          responseText += '\n📎 Included attachment content analysis';
        }
        
        setResponse(responseText);
      } else {
        setResponse(`Bot Error: ${result.data.error}`);
      }
    } catch (error) {
      setResponse(`Network error: ${error}`);
    }
    setBotLoading(false);
  };

  return (
    <div className="workitem-assistant">
      <div className="container">
        <div className="workitem-form">
          <h3>Workitem Information</h3>
          
          <div className="api-section">
            <h4>Fetch from API</h4>
            <div className="form-row">
              <div className="form-group">
                <label>Workitem Number:</label>
                <input
                  type="text"
                  value={workitemNumber}
                  onChange={(e) => setWorkitemNumber(e.target.value)}
                  placeholder="e.g., W98"
                />
              </div>
              <div className="form-group">
                <label>Auth Token:</label>
                <input
                  type="password"
                  value={authToken}
                  onChange={(e) => setAuthToken(e.target.value)}
                  placeholder="JWT token"
                />
              </div>
            </div>
            <button 
              onClick={fetchWorkitemDetails}
              disabled={fetchLoading || !workitemNumber.trim() || !authToken.trim()}
              className="fetch-button"
            >
              {fetchLoading ? 'Fetching...' : 'Fetch Workitem Details'}
            </button>
          </div>

          <div className="manual-section">
            <h4>Workitem Details {workitemData.workitemNumber && `(${workitemData.workitemNumber})`}</h4>
            
            {workitemData.owner && (
              <div className="workitem-info">
                <div className="info-row">
                  <span className="info-label">Owner:</span>
                  <span className="info-value">{workitemData.owner}</span>
                </div>
                {workitemData.quantification && (
                  <div className="info-row">
                    <span className="info-label">Duration:</span>
                    <span className="info-value">{workitemData.quantification}</span>
                  </div>
                )}
                {workitemData.progress !== undefined && (
                  <div className="info-row">
                    <span className="info-label">Progress:</span>
                    <span className="info-value">{workitemData.progress}%</span>
                  </div>
                )}
              </div>
            )}
            
            <div className="form-group">
              <label>Description:</label>
              <textarea
                value={workitemData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                placeholder="Enter workitem description..."
                rows={3}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Status:</label>
              <select
                value={workitemData.status}
                onChange={(e) => handleInputChange('status', e.target.value)}
              >
                <option value="">Select status</option>
                <option value="Not Started">Not Started</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="On Hold">On Hold</option>
              </select>
            </div>

            <div className="form-group">
              <label>Priority:</label>
              <select
                value={workitemData.priority}
                onChange={(e) => handleInputChange('priority', e.target.value)}
              >
                <option value="">Select priority</option>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label>Linked Items (comma-separated):</label>
            <input
              type="text"
              value={workitemData.linkedItems.join(', ')}
              onChange={(e) => handleArrayInput('linkedItems', e.target.value)}
              placeholder="User Authentication, Dashboard UI, Email Templates"
            />
          </div>

          <div className="form-group">
            <label>Comments (comma-separated):</label>
            <input
              type="text"
              value={workitemData.comments.join(', ')}
              onChange={(e) => handleArrayInput('comments', e.target.value)}
              placeholder="Integration with CRM, Mobile-first design"
            />
          </div>

        </div>

        <div className="assistant-panel">
          <div className="tabs">
            <button 
              className={`tab ${activeTab === 'summary' ? 'active' : ''}`}
              onClick={() => setActiveTab('summary')}
            >
              Summary
            </button>
            <button 
              className={`tab ${activeTab === 'proposal' ? 'active' : ''}`}
              onClick={() => setActiveTab('proposal')}
            >
              Business Proposal
            </button>
            <button 
              className={`tab ${activeTab === 'templates' ? 'active' : ''}`}
              onClick={() => setActiveTab('templates')}
            >
              Templates
            </button>
            <button 
              className={`tab ${activeTab === 'bot' ? 'active' : ''}`}
              onClick={() => setActiveTab('bot')}
            >
              Ask Bot
            </button>
          </div>

          <div className="tab-content">
            {activeTab === 'summary' && (
              <div className="summary-section">
                <h3>Workitem Summarizer</h3>
                <p>Get a comprehensive summary of your workitem including creator, subscribers, progress, activities, and all related information.</p>
                <button 
                  onClick={summarizeWorkitem}
                  disabled={loading || !workitemData.description}
                  className="action-button summarize-button"
                >
                  {loading ? 'Summarizing...' : 'Generate Workitem Summary'}
                </button>
              </div>
            )}

            {activeTab === 'proposal' && (
              <div className="proposal-section">
                <h3>Business Proposal Generator</h3>
                <p>Generate a professional business proposal based on your workitem details using templates.</p>
                
                <div className="proposal-options">
                  <div className="form-group">
                    <label>Select Template:</label>
                    <select
                      value={selectedTemplate}
                      onChange={(e) => setSelectedTemplate(e.target.value)}
                    >
                      {availableTemplates.map((template, index) => (
                        <option key={index} value={template.path}>
                          {template.name} {template.isDefault ? '(Default)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  
                  <div className="form-group">
                    <label>
                      <input
                        type="checkbox"
                        checked={createGoogleDoc}
                        onChange={(e) => setCreateGoogleDoc(e.target.checked)}
                      />
                      Create Google Doc
                    </label>
                  </div>

                  <div className="attachment-options">
                    <h4>Attachment Processing</h4>
                    <div className="form-group">
                      <label>
                        <input
                          type="checkbox"
                          checked={attachmentProcessing.enabled}
                          onChange={(e) => setAttachmentProcessing(prev => ({
                            ...prev,
                            enabled: e.target.checked
                          }))}
                        />
                        Include Attachment Content in Proposal
                      </label>
                    </div>
                    
                    {attachmentProcessing.enabled && (
                      <div className="attachment-settings">
                        <div className="form-row">
                          <div className="form-group">
                            <label>Max Content Length per File:</label>
                            <select
                              value={attachmentProcessing.maxContentLength}
                              onChange={(e) => setAttachmentProcessing(prev => ({
                                ...prev,
                                maxContentLength: parseInt(e.target.value)
                              }))}
                            >
                              <option value={5000}>5,000 characters</option>
                              <option value={10000}>10,000 characters</option>
                              <option value={15000}>15,000 characters</option>
                              <option value={20000}>20,000 characters</option>
                            </select>
                          </div>
                          
                          <div className="form-group">
                            <label>Concurrent Processing:</label>
                            <select
                              value={attachmentProcessing.maxConcurrent}
                              onChange={(e) => setAttachmentProcessing(prev => ({
                                ...prev,
                                maxConcurrent: parseInt(e.target.value)
                              }))}
                            >
                              <option value={1}>1 file at a time</option>
                              <option value={3}>3 files at a time</option>
                              <option value={5}>5 files at a time</option>
                            </select>
                          </div>
                        </div>
                        
                        <div className="form-group">
                          <label>
                            <input
                              type="checkbox"
                              checked={attachmentProcessing.includeImages}
                              onChange={(e) => setAttachmentProcessing(prev => ({
                                ...prev,
                                includeImages: e.target.checked
                              }))}
                            />
                            Include Image Files (metadata only)
                          </label>
                        </div>

                        <div className="attachment-upload-section">
                          <h5>Upload Attachments</h5>
                          <div className="form-group">
                            <label>Select Files (PDF, Word, Excel, Text, Images):</label>
                            <input
                              type="file"
                              multiple
                              accept=".pdf,.docx,.doc,.xlsx,.xls,.csv,.txt,.md,.jpg,.jpeg,.png,.gif,.bmp"
                              onChange={handleAttachmentUpload}
                              style={{ marginBottom: '10px' }}
                            />
                          </div>

                          {attachmentPreviews.length > 0 && (
                            <div className="uploaded-files">
                              <h6>Uploaded Files ({attachmentPreviews.length}):</h6>
                              <div className="file-list">
                                {attachmentPreviews.map((file, index) => (
                                  <div key={index} className="file-item">
                                    <div className="file-info">
                                      <span className="file-name">{file.name}</span>
                                      <span className="file-size">
                                        ({(file.size / 1024).toFixed(1)} KB)
                                      </span>
                                    </div>
                                    <button
                                      onClick={() => removeAttachment(index)}
                                      className="remove-file-button"
                                      type="button"
                                    >
                                      ×
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <button 
                            onClick={processUploadedAttachments}
                            disabled={loading || uploadedAttachments.length === 0}
                            className="action-button process-attachments-button"
                            style={{ marginTop: '10px' }}
                          >
                            {loading ? 'Processing...' : 'Preview Attachments'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="proposal-actions">
                  <button 
                    onClick={createProposalWithTemplate}
                    disabled={loading || !workitemData.description}
                    className="action-button proposal-button"
                  >
                    {loading ? 'Generating Proposal...' : 'Generate Business Proposal'}
                  </button>
                  
                  <button 
                    onClick={createProposal}
                    disabled={loading || !workitemData.description}
                    className="action-button basic-proposal-button"
                  >
                    {loading ? 'Generating...' : 'Generate Basic Proposal (AI Only)'}
                  </button>
                </div>

                {googleDocUrl && (
                  <div className="google-doc-link">
                    <h4>Generated Google Doc:</h4>
                    <a href={googleDocUrl} target="_blank" rel="noopener noreferrer">
                      Open Google Doc
                    </a>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'templates' && (
              <div className="templates-section">
                <h3>Template Management</h3>
                <p>Upload custom templates or view available templates for proposal generation.</p>
                
                <div className="template-upload">
                  <h4>Upload New Template</h4>
                  <div className="form-group">
                    <label>Select Template File (.txt or .md only):</label>
                    <input
                      type="file"
                      accept=".txt,.md"
                      onChange={(e) => setTemplateFile(e.target.files?.[0] || null)}
                    />
                    <small style={{color: '#666', marginTop: '5px', display: 'block'}}>
                      Note: Only text (.txt) and markdown (.md) files are supported. 
                      Use template variables like {`{{TITLE}}`}, {`{{OWNER}}`}, {`{{STATUS}}`}, etc.
                    </small>
                  </div>
                  <button 
                    onClick={uploadTemplate}
                    disabled={!templateFile || loading}
                    className="action-button upload-button"
                  >
                    {loading ? 'Uploading...' : 'Upload Template'}
                  </button>
                </div>

                <div className="available-templates">
                  <h4>Available Templates</h4>
                  <div className="templates-list">
                    {availableTemplates.map((template, index) => (
                      <div key={index} className="template-item">
                        <div className="template-info">
                          <strong>{template.name}</strong>
                          {template.isDefault && <span className="default-badge">Default</span>}
                          {template.uploadDate && (
                            <span className="upload-date">
                              Uploaded: {new Date(template.uploadDate).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => {
                            setSelectedTemplate(template.path);
                            setActiveTab('proposal');
                          }}
                          className="use-template-button"
                        >
                          Use Template
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'bot' && (
              <div className="chat-interface">
                <div className="chat-header">
                  <div className="bot-avatar">
                    <div className="bot-icon">🤖</div>
                  </div>
                  <div className="bot-info">
                    <h3 className="bot-name">Workitem Intelligence Assistant</h3>
                    <div className="bot-status">
                      <span className="status-indicator online"></span>
                      <span className="status-text">
                        {workitemData.workitemNumber ? `Analyzing ${workitemData.workitemNumber}` : 'Ready to help'}
                      </span>
                    </div>
                  </div>
                  <div className="chat-actions">
                    {workitemData.workitemNumber && (
                      <div className="context-badge">
                        <span className="context-count">
                          {(workitemData.activities?.length || 0) + (workitemData.attachments?.length || 0)}
                        </span>
                        <span className="context-label">Data Points</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="chat-messages">
                  <div className="welcome-message">
                    <div className="message bot-message">
                      <div className="message-avatar">
                        <div className="bot-icon-small">🤖</div>
                      </div>
                      <div className="message-content">
                        <div className="message-bubble bot-bubble">
                          <p>👋 Hi! I'm your intelligent workitem analyst. I have access to comprehensive data and can provide deep insights about your workitem.</p>
                          
                          {workitemData.workitemNumber ? (
                            <div className="workitem-context">
                              <div className="context-header">📊 Current Analysis Context:</div>
                              <div className="context-details">
                                <span className="context-item">📋 {workitemData.workitemNumber}</span>
                                {workitemData.owner && <span className="context-item">👤 {workitemData.owner}</span>}
                                {workitemData.status && <span className="context-item">📈 {workitemData.status}</span>}
                                {workitemData.activities && workitemData.activities.length > 0 && (
                                  <span className="context-item">💬 {workitemData.activities.length} activities</span>
                                )}
                                {workitemData.attachments && workitemData.attachments.length > 0 && (
                                  <span className="context-item">📎 {workitemData.attachments.length} docs</span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <p>Load a workitem first to unlock my full analytical capabilities!</p>
                          )}
                        </div>
                        <div className="message-time">Just now</div>
                      </div>
                    </div>
                  </div>

                  {/* Quick Reply Suggestions */}
                  <div className="quick-replies">
                    <div className="quick-replies-label">💡 Try asking:</div>
                    <div className="quick-reply-buttons">
                      <button 
                        className="quick-reply-btn"
                        onClick={() => setBotQuestion("What's the current status and should I be concerned about anything?")}
                        disabled={botLoading}
                      >
                        📊 Status & Risks
                      </button>
                      <button 
                        className="quick-reply-btn"
                        onClick={() => setBotQuestion("Who are the key people involved and what are they doing?")}
                        disabled={botLoading}
                      >
                        👥 Team Analysis
                      </button>
                      <button 
                        className="quick-reply-btn"
                        onClick={() => setBotQuestion("What are the recent activities and any important updates?")}
                        disabled={botLoading}
                      >
                        📈 Recent Updates
                      </button>
                      <button 
                        className="quick-reply-btn"
                        onClick={() => setBotQuestion("Analyze the attached documents and tell me key insights")}
                        disabled={botLoading}
                      >
                        📄 Document Insights
                      </button>
                      <button 
                        className="quick-reply-btn"
                        onClick={() => setBotQuestion("What are the next steps and recommendations?")}
                        disabled={botLoading}
                      >
                        🎯 Next Steps
                      </button>
                    </div>
                  </div>

                  {/* Dynamic Response Area */}
                  {response && (
                    <div className="message bot-message">
                      <div className="message-avatar">
                        <div className="bot-icon-small">🤖</div>
                      </div>
                      <div className="message-content">
                        <div className="message-bubble bot-bubble">
                          <div className="response-content">
                            {response.split('\n').map((line, index) => (
                              line.trim() ? <p key={index}>{line}</p> : <br key={index} />
                            ))}
                          </div>
                        </div>
                        <div className="message-time">Now</div>
                      </div>
                    </div>
                  )}

                  {botLoading && (
                    <div className="message bot-message">
                      <div className="message-avatar">
                        <div className="bot-icon-small">🤖</div>
                      </div>
                      <div className="message-content">
                        <div className="message-bubble bot-bubble">
                          <div className="typing-indicator">
                            <span className="typing-dot"></span>
                            <span className="typing-dot"></span>
                            <span className="typing-dot"></span>
                          </div>
                          <span className="typing-text">Analyzing workitem data...</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="chat-input-container">
                  <div className="input-wrapper">
                    <div className="input-field">
                      <textarea
                        value={botQuestion}
                        onChange={(e) => setBotQuestion(e.target.value)}
                        placeholder="Ask me anything about this workitem..."
                        rows={1}
                        onKeyPress={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            askBot();
                          }
                        }}
                        disabled={botLoading}
                      />
                    </div>
                    <div className="input-actions">
                      <button 
                        className="send-button"
                        onClick={askBot}
                        disabled={botLoading || !botQuestion.trim()}
                        title={botLoading ? 'Processing...' : 'Send message'}
                      >
                        {botLoading ? (
                          <div className="send-spinner"></div>
                        ) : (
                          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                            <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="input-hint">
                    Press Enter to send • Shift+Enter for new line
                  </div>
                </div>
              </div>
            )}
          </div>

          {activeTab !== 'bot' && (
            <div className="response-section">
              <h4>Response:</h4>
              <div className="response-content">
                {loading ? (
                  <div className="loading">Processing your request...</div>
                ) : (
                  <pre>{response || 'No response yet. Fill in the workitem details and choose an action above.'}</pre>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WorkitemAssistant;