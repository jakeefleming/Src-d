import nodemailer from 'nodemailer';

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

/**
 * Create email transporter - supports multiple email services
 * 
 * NOTE: The email in .env (GMAIL_USER/SMTP_USER) is the FROM address - 
 * this is the email account that SENDS the password reset emails.
 * The user's email (entered in the forgot password form) is the TO address - 
 * where the reset email will be delivered.
 */
function createTransporter() {
  // If SMTP is configured, use it
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  // For Gmail (common development setup)
  // GMAIL_USER is the FROM address (your Gmail account that sends emails)
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD, // Use App Password, not regular password
      },
    });
  }

  // Development: Use console logging if no email configured
  return null;
}

/**
 * Send password reset email
 * @param {string} email - The TO address (user's email from the form)
 * @param {string} resetToken - The password reset token
 */
export async function sendPasswordResetEmail(email, resetToken) {
  const resetUrl = `${FRONTEND_URL}/reset-password?token=${resetToken}`;

  // If no email service configured, log to console (development)
  const transporter = createTransporter();
  if (!transporter) {
    console.log('\n=== PASSWORD RESET EMAIL (Email not configured) ===');
    console.log(`To: ${email}`);
    console.log(`Subject: Reset Your Password`);
    console.log(`Reset Link: ${resetUrl}`);
    console.log(`Token: ${resetToken}`);
    console.log('==================================================\n');
    return { sent: false, message: 'Email service not configured. Check console for reset link.' };
  }

  try {
    const mailOptions = {
      from: process.env.EMAIL_FROM || process.env.SMTP_USER || process.env.GMAIL_USER, // FROM: Your sending email (from .env)
      to: email, // TO: User's email (from the forgot password form)
      subject: 'Reset Your Password - Src\'d',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2563eb;">Reset Your Password</h2>
          <p>You requested to reset your password for your Src'd account.</p>
          <p>Click the button below to reset your password:</p>
          <a href="${resetUrl}" 
             style="display: inline-block; padding: 12px 24px; background-color: #2563eb; color: white; text-decoration: none; border-radius: 6px; margin: 20px 0;">
            Reset Password
          </a>
          <p>Or copy and paste this link into your browser:</p>
          <p style="color: #666; word-break: break-all;">${resetUrl}</p>
          <p style="color: #999; font-size: 12px; margin-top: 30px;">
            This link will expire in 1 hour. If you didn't request this, please ignore this email.
          </p>
        </div>
      `,
      text: `Reset your password by visiting: ${resetUrl}\n\nThis link expires in 1 hour.`,
    };

    await transporter.sendMail(mailOptions);
    return { sent: true, message: 'Password reset email sent successfully' };
  } catch (error) {
    console.error('Error sending password reset email:', error);
    // Fallback to console logging if email fails
    console.log('\n=== PASSWORD RESET EMAIL (Email failed, using console) ===');
    console.log(`To: ${email}`);
    console.log(`Reset Link: ${resetUrl}`);
    console.log(`Token: ${resetToken}`);
    console.log('==================================================\n');
    return { sent: false, message: 'Email sending failed. Check console for reset link.', error: error.message };
  }
}
