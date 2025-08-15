# Google Services Setup Guide

To enable Google Drive and Google Docs integration, you need to set up Google Cloud credentials.

## Steps:

1. **Create a Google Cloud Project:**
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a new project or select an existing one

2. **Enable APIs:**
   - Enable Google Drive API
   - Enable Google Docs API

3. **Create Service Account:**
   - Go to IAM & Admin > Service Accounts
   - Create a new service account
   - Download the JSON key file
   - Rename it to `google-service-account.json`
   - Place it in the project root directory

4. **Set up permissions:**
   - Share your Google Drive folder with the service account email
   - Or make documents publicly accessible

## Alternative: OAuth Setup

If you prefer OAuth instead of service account:

1. Create OAuth 2.0 credentials
2. Download client configuration
3. Implement OAuth flow in the frontend

## Testing

Once set up, the application will be able to:
- Access Google Drive files attached to workitems
- Create Google Docs with generated proposals
- Use custom templates for document generation

## Security Note

Keep your `google-service-account.json` file secure and never commit it to version control.
Add it to your `.gitignore` file.