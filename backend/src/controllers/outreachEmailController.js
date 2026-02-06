import { getUserGmailToken } from './gmailController.js';
import { getUserOutlookToken } from './outlookController.js';
import { sendEmail as sendGmailEmail } from '../utils/gmailService.js';
import { sendEmail as sendOutlookEmail } from '../utils/outlookService.js';
import User from '../models/User.js';

/**
 * Send outreach email via Gmail or Outlook
 */
export async function sendOutreachEmail(req, res, next) {
  try {
    const { to, subject, body, provider } = req.body;
    const userId = req.userId;

    if (!to || !subject || !body) {
      return res.status(400).json({ message: 'to, subject, and body are required' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(to)) {
      return res.status(400).json({ message: 'Invalid email address' });
    }

    // Determine which provider to use (default to Gmail if both are connected)
    const user = await User.findById(userId).select('gmailEmail gmailTokenExpiresAt outlookEmail outlookTokenExpiresAt');
    const gmailConnected = !!(user.gmailEmail && user.gmailTokenExpiresAt && new Date() < user.gmailTokenExpiresAt);
    const outlookConnected = !!(user.outlookEmail && user.outlookTokenExpiresAt && new Date() < user.outlookTokenExpiresAt);

    let emailProvider = provider || (outlookConnected ? 'outlook' : gmailConnected ? 'gmail' : null);

    if (!emailProvider) {
      return res.status(401).json({ 
        message: 'No email provider connected. Please connect your Gmail or Outlook account first.',
        code: 'NO_EMAIL_PROVIDER_CONNECTED'
      });
    }

    if (emailProvider === 'outlook' && !outlookConnected) {
      return res.status(401).json({ 
        message: 'Outlook not connected. Please connect your Outlook account first.',
        code: 'OUTLOOK_NOT_CONNECTED'
      });
    }

    if (emailProvider === 'gmail' && !gmailConnected) {
      return res.status(401).json({ 
        message: 'Gmail not connected. Please connect your Gmail account first.',
        code: 'GMAIL_NOT_CONNECTED'
      });
    }

    // Get access token and send email
    let accessToken;
    let result;

    if (emailProvider === 'outlook') {
      try {
        accessToken = await getUserOutlookToken(userId);
        result = await sendOutlookEmail(accessToken, to, subject, body);
      } catch (error) {
        if (error.message === 'Outlook not connected') {
          return res.status(401).json({ 
            message: 'Outlook not connected. Please connect your Outlook account first.',
            code: 'OUTLOOK_NOT_CONNECTED'
          });
        }
        throw error;
      }
    } else {
      try {
        accessToken = await getUserGmailToken(userId);
        result = await sendGmailEmail(accessToken, to, subject, body);
      } catch (error) {
        if (error.message === 'Gmail not connected') {
          return res.status(401).json({ 
            message: 'Gmail not connected. Please connect your Gmail account first.',
            code: 'GMAIL_NOT_CONNECTED'
          });
        }
        throw error;
      }
    }

    res.json({
      message: 'Email sent successfully',
      messageId: result.id,
      provider: emailProvider,
    });
  } catch (error) {
    console.error('Failed to send email:', error);
    
    if (error.message?.includes('not connected')) {
      return res.status(401).json({ 
        message: error.message,
        code: error.message.includes('Outlook') ? 'OUTLOOK_NOT_CONNECTED' : 'GMAIL_NOT_CONNECTED'
      });
    }

    if (error.code === 401 || error.response?.status === 401) {
      return res.status(401).json({ 
        message: 'Email authentication expired. Please reconnect your email account.',
        code: 'EMAIL_TOKEN_EXPIRED'
      });
    }

    next(error);
  }
}
