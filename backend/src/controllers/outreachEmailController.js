import { getUserGmailToken } from './gmailController.js';
import { sendEmail } from '../utils/gmailService.js';

/**
 * Send outreach email via Gmail
 */
export async function sendOutreachEmail(req, res, next) {
  try {
    const { to, subject, body } = req.body;
    const userId = req.userId;

    if (!to || !subject || !body) {
      return res.status(400).json({ message: 'to, subject, and body are required' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(to)) {
      return res.status(400).json({ message: 'Invalid email address' });
    }

    // Get or refresh Gmail access token
    let accessToken;
    try {
      accessToken = await getUserGmailToken(userId);
    } catch (error) {
      return res.status(401).json({ 
        message: 'Gmail not connected. Please connect your Gmail account first.',
        code: 'GMAIL_NOT_CONNECTED'
      });
    }

    // Send email via Gmail API
    const result = await sendEmail(accessToken, to, subject, body);

    res.json({
      message: 'Email sent successfully',
      messageId: result.id,
    });
  } catch (error) {
    console.error('Failed to send email:', error);
    
    if (error.message === 'Gmail not connected') {
      return res.status(401).json({ 
        message: 'Gmail not connected. Please connect your Gmail account first.',
        code: 'GMAIL_NOT_CONNECTED'
      });
    }

    if (error.code === 401 || error.response?.status === 401) {
      return res.status(401).json({ 
        message: 'Gmail authentication expired. Please reconnect your Gmail account.',
        code: 'GMAIL_TOKEN_EXPIRED'
      });
    }

    next(error);
  }
}
