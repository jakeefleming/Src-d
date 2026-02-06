# Outlook/Microsoft Graph Integration Setup Guide

This guide will walk you through setting up Outlook email integration and Microsoft Sign-In for your application.

## Prerequisites

- A Microsoft Azure account (free tier is sufficient)
- Access to Azure Portal (https://portal.azure.com)

## Step 1: Register Your Application in Azure AD

1. **Go to Azure Portal**
   - Navigate to https://portal.azure.com
   - Sign in with your Microsoft account

2. **Create App Registration**
   - Click on "Azure Active Directory" (or search for it)
   - In the left sidebar, click "App registrations"
   - Click "+ New registration"

3. **Configure App Registration**
   - **Name**: Enter your app name (e.g., "Src'd")
   - **Supported account types**: Choose one of:
     - "Accounts in any organizational directory and personal Microsoft accounts" (Recommended for most apps)
     - "Accounts in any organizational directory" (For business apps only)
     - "Personal Microsoft accounts only" (For consumer apps)
   - **Redirect URI**: 
     - Platform: "Web"
     - URL: `http://localhost:4000/api/auth/microsoft/callback` (for development)
     - For production, add: `https://yourdomain.com/api/auth/microsoft/callback`
   - Click "Register"

4. **Save Your Credentials**
   - After registration, you'll see the "Overview" page
   - **Application (client) ID**: Copy this value - this is your `MICROSOFT_CLIENT_ID`
   - Click "Certificates & secrets" in the left sidebar
   - Click "+ New client secret"
   - **Description**: Enter a description (e.g., "Production Secret")
   - **Expires**: Choose expiration (24 months recommended)
   - Click "Add"
   - **IMPORTANT**: Copy the **"Value"** column immediately - this is your `MICROSOFT_CLIENT_SECRET`
     - ⚠️ **NOT the "Secret ID"** - you need the actual secret **Value** (it looks like a long random string)
     - ⚠️ You won't be able to see this value again after leaving the page!
     - The "Secret ID" is just an identifier and won't work for authentication

## Step 2: Configure API Permissions

1. **Add Required Permissions**
   - In your app registration, click "API permissions" in the left sidebar
   - Click "+ Add a permission"
   - Select "Microsoft Graph"
   - Choose "Delegated permissions"
   - Add the following permissions:
     - `User.Read` (to read user profile)
     - `User.ReadWrite` (to update user profile)
     - `Mail.Send` (to send emails)
     - `offline_access` (to get refresh tokens)
   - Click "Add permissions"

2. **Grant Admin Consent** (if required)
   - If you see a "Grant admin consent" button, click it
   - This is required for organizational accounts
   - For personal Microsoft accounts, users will consent during sign-in

## Step 3: Configure Redirect URIs

1. **Add Redirect URIs**
   - Click "Authentication" in the left sidebar
   - Under "Redirect URIs", add:
     - `http://localhost:4000/api/auth/microsoft/callback` (for Microsoft Sign-In)
     - `http://localhost:4000/api/auth/outlook/callback` (for Outlook OAuth)
   - For production, add:
     - `https://yourdomain.com/api/auth/microsoft/callback`
     - `https://yourdomain.com/api/auth/outlook/callback`
   - Under "Implicit grant and hybrid flows", ensure "ID tokens" is checked
   - Click "Save"

## Step 4: Update Your .env File

Add the following environment variables to your `backend/.env` file:

```env
# Microsoft OAuth Configuration
MICROSOFT_CLIENT_ID=your-application-client-id-here
MICROSOFT_CLIENT_SECRET=your-client-secret-value-here

# Optional: Custom callback URLs (defaults shown)
MICROSOFT_CALLBACK_URL=http://localhost:4000/api/auth/outlook/callback
MICROSOFT_SIGNIN_CALLBACK_URL=http://localhost:4000/api/auth/microsoft/callback
```

**Important Notes:**
- Replace `your-application-client-id-here` with your Application (client) ID from Step 1
- Replace `your-client-secret-value-here` with the secret value you copied in Step 1
- Make sure there are no extra spaces or quotes around the values
- Never commit your `.env` file to version control

## Step 5: Test the Integration

1. **Start Your Backend Server**
   ```bash
   cd backend
   npm start
   ```

2. **Check Server Logs**
   - You should see: `✓ Microsoft OAuth credentials configured`
   - If you see warnings, double-check your `.env` file

3. **Test Microsoft Sign-In**
   - Go to your login page
   - Click "Sign in with Microsoft"
   - You should be redirected to Microsoft's sign-in page
   - After signing in, you should be redirected back to your app

4. **Test Outlook Connection**
   - Go to Investor Profile page
   - Click "Connect Outlook"
   - Complete the OAuth flow
   - You should see "Connected to Outlook" with your email

5. **Test Email Sending**
   - Go to a company profile
   - Click "Reach Out"
   - Generate an email
   - Click "Send"
   - The email should be sent via Outlook

## Troubleshooting

### Error: "Microsoft OAuth credentials not configured"
- Check that `MICROSOFT_CLIENT_ID` and `MICROSOFT_CLIENT_SECRET` are in your `.env` file
- Make sure there are no extra spaces or quotes
- Restart your backend server after adding the variables

### Error: "Redirect URI mismatch"
- Verify that your redirect URIs in Azure Portal match exactly what's in your `.env` file
- Check for trailing slashes or protocol mismatches (http vs https)

### Error: "Invalid client secret"
- Your client secret may have expired
- Generate a new secret in Azure Portal and update your `.env` file

### Error: "Insufficient permissions"
- Make sure you've added all required API permissions in Azure Portal
- Grant admin consent if required
- Users may need to consent to permissions during sign-in

### Emails Not Sending
- Verify that `Mail.Send` permission is granted
- Check that the user has consented to email sending permissions
- Check backend logs for detailed error messages

## Production Deployment

When deploying to production:

1. **Update Redirect URIs**
   - Add your production URLs to Azure Portal
   - Update `MICROSOFT_CALLBACK_URL` and `MICROSOFT_SIGNIN_CALLBACK_URL` in your production `.env`

2. **Use Environment Variables**
   - Never hardcode credentials in your code
   - Use your hosting platform's environment variable system

3. **Rotate Secrets Regularly**
   - Set expiration dates for client secrets
   - Rotate secrets before they expire

4. **Monitor Usage**
   - Check Azure Portal for API usage and errors
   - Set up alerts for authentication failures

## Additional Resources

- [Microsoft Graph API Documentation](https://docs.microsoft.com/en-us/graph/)
- [Azure AD App Registration Guide](https://docs.microsoft.com/en-us/azure/active-directory/develop/quickstart-register-app)
- [Microsoft Graph Mail API](https://docs.microsoft.com/en-us/graph/api/resources/mail-api-overview)

## Summary of Required Environment Variables

```env
MICROSOFT_CLIENT_ID=<your-azure-app-client-id>
MICROSOFT_CLIENT_SECRET=<your-azure-client-secret>
MICROSOFT_CALLBACK_URL=http://localhost:4000/api/auth/outlook/callback
MICROSOFT_SIGNIN_CALLBACK_URL=http://localhost:4000/api/auth/microsoft/callback
```

That's it! Your Outlook integration should now be ready to use.
